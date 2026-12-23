import { addDays, addMonths, endOfMonth, startOfMonth } from "date-fns";
import { requirePermission } from "@/lib/auth/guard";
import { can } from "@/lib/domain/permissions";
import { loadCalendar, type CalendarFilters } from "@/lib/services/calendar";
import { loadFormOptions } from "@/lib/services/projects";
import { PROJECT_STATUSES, PRIORITIES } from "@/lib/domain/enums";
import { PRIORITY_LABELS, PROJECT_STATUS_LABELS } from "@/lib/domain/labels";
import {
  Breadcrumb,
  Card,
  CardBody,
  Field,
  PageHeader,
  Select,
  TextInput,
  buttonClass,
} from "@/components/ui";
import {
  AgendaView,
  MonthView,
  TimelineView,
  WeekView,
} from "@/components/domain/calendar-views";
import { dayRange, formatDay, toDateInputValue, toDay, weekStart } from "@/lib/utils/dates";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

export const metadata = { title: "Calendar" };

const VIEWS = [
  { key: "settimana", label: "Week" },
  { key: "mese", label: "Month" },
  { key: "agenda", label: "Agenda" },
  { key: "squadra", label: "By crew" },
  { key: "commessa", label: "By project" },
] as const;

type ViewKey = (typeof VIEWS)[number]["key"];

type SearchParams = {
  vista?: string;
  data?: string;
  squadra?: string;
  fornitore?: string;
  planner?: string;
  regione?: string;
  area?: string;
  stato?: string;
  priorita?: string;
  critiche?: string;
};

function resolveView(value: string | undefined): ViewKey {
  return VIEWS.find((view) => view.key === value)?.key ?? "settimana";
}

/** Periodo mostrato in base alla vista scelta. */
function resolvePeriod(view: ViewKey, anchor: Date): { from: Date; to: Date } {
  if (view === "mese") {
    return { from: startOfMonth(anchor), to: endOfMonth(anchor) };
  }
  if (view === "agenda") {
    return { from: toDay(anchor), to: addDays(toDay(anchor), 30) };
  }
  if (view === "squadra" || view === "commessa") {
    return { from: weekStart(anchor), to: addDays(weekStart(anchor), 27) };
  }
  return { from: weekStart(anchor), to: addDays(weekStart(anchor), 6) };
}

function shiftAnchor(view: ViewKey, anchor: Date, direction: -1 | 1): Date {
  if (view === "mese") return addMonths(anchor, direction);
  if (view === "agenda") return addDays(anchor, direction * 30);
  if (view === "squadra" || view === "commessa") return addDays(anchor, direction * 28);
  return addDays(anchor, direction * 7);
}

function buildHref(params: SearchParams, overrides: Partial<SearchParams>): string {
  const merged = { ...params, ...overrides };
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value) query.set(key, value);
  }
  const suffix = query.toString();
  return suffix ? `/calendario?${suffix}` : "/calendario";
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePermission("commesse.visualizza");
  const params = await searchParams;

  const view = resolveView(params.vista);
  const anchor = params.data ? toDay(params.data) : toDay(new Date());
  const { from, to } = resolvePeriod(view, anchor);

  const filters: CalendarFilters = {
    teamId: params.squadra || undefined,
    supplierId: params.fornitore || undefined,
    plannerId: params.planner || undefined,
    region: params.regione || undefined,
    macroArea: params.area || undefined,
    status: params.stato || undefined,
    priority: params.priorita || undefined,
    soloCritiche: params.critiche === "1",
  };

  const [data, options] = await Promise.all([
    loadCalendar({
      user: { id: user.id, role: user.role, supplierId: user.supplierId },
      from,
      to,
      filters,
    }),
    loadFormOptions(user),
  ]);

  const days = dayRange(
    from,
    Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1,
  );

  const teamOptions = data.teams.map((team) => ({
    id: team.id,
    code: team.code,
    name: team.name,
  }));

  return (
    <>
      <PageHeader
        title="Shared calendar"
        description="In the week view each row is a crew. Unavailable days are highlighted."
        breadcrumb={
          <Breadcrumb
            items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Calendar" }]}
          />
        }
      />

      <Card className="mb-4">
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label="Calendar views" className="flex flex-wrap gap-1">
              {VIEWS.map((item) => (
                <Link
                  key={item.key}
                  href={buildHref(params, { vista: item.key })}
                  aria-current={item.key === view ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-lg border px-3 py-2 text-sm font-semibold",
                    item.key === view
                      ? "border-brand-600 bg-brand-50 text-brand-800"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="ml-auto flex items-center gap-2">
              <Link
                href={buildHref(params, {
                  data: toDateInputValue(shiftAnchor(view, anchor, -1)),
                })}
                className={buttonClass("secondario", "piccolo")}
              >
                Previous period
              </Link>
              <Link
                href={buildHref(params, { data: toDateInputValue(new Date()) })}
                className={buttonClass("secondario", "piccolo")}
              >
                Today
              </Link>
              <Link
                href={buildHref(params, {
                  data: toDateInputValue(shiftAnchor(view, anchor, 1)),
                })}
                className={buttonClass("secondario", "piccolo")}
              >
                Next period
              </Link>
            </div>
          </div>

          <p className="text-sm font-semibold text-slate-700">
            Period shown: {formatDay(from)} - {formatDay(to)}
          </p>

          <form method="get" action="/calendario" className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <input type="hidden" name="vista" value={view} />
            <Field label="Reference date" htmlFor="data">
              <TextInput
                id="data"
                name="data"
                type="date"
                defaultValue={toDateInputValue(anchor)}
              />
            </Field>
            <Field label="Crew" htmlFor="squadra">
              <Select id="squadra" name="squadra" defaultValue={params.squadra ?? ""}>
                <option value="">All</option>
                {options.teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.code} - {team.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Supplier" htmlFor="fornitore">
              <Select
                id="fornitore"
                name="fornitore"
                defaultValue={params.fornitore ?? ""}
              >
                <option value="">All</option>
                {options.suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Planner" htmlFor="planner">
              <Select id="planner" name="planner" defaultValue={params.planner ?? ""}>
                <option value="">All</option>
                {options.planners.map((planner) => (
                  <option key={planner.id} value={planner.id}>
                    {planner.fullName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Region" htmlFor="regione">
              <Select id="regione" name="regione" defaultValue={params.regione ?? ""}>
                <option value="">All</option>
                {options.regions.map((region) => (
                  <option key={region} value={region}>
                    {region}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Macro area" htmlFor="area">
              <Select id="area" name="area" defaultValue={params.area ?? ""}>
                <option value="">All</option>
                <option value="NORD">North</option>
                <option value="CENTRO">Centre</option>
                <option value="SUD">South</option>
                <option value="ISOLE">Islands</option>
              </Select>
            </Field>
            <Field label="Status" htmlFor="stato">
              <Select id="stato" name="stato" defaultValue={params.stato ?? ""}>
                <option value="">All</option>
                {PROJECT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {PROJECT_STATUS_LABELS[status]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Priority" htmlFor="priorita">
              <Select id="priorita" name="priorita" defaultValue={params.priorita ?? ""}>
                <option value="">All</option>
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {PRIORITY_LABELS[priority]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Critical only" htmlFor="critiche">
              <Select id="critiche" name="critiche" defaultValue={params.critiche ?? ""}>
                <option value="">No</option>
                <option value="1">Show only blocked, incomplete requirements, or critical</option>
              </Select>
            </Field>
            <div className="flex items-end gap-2">
              <button type="submit" className={buttonClass("primario", "normale")}>
                Apply filters
              </button>
              <Link
                href={`/calendario?vista=${view}`}
                className={buttonClass("secondario", "normale")}
              >
                Reset
              </Link>
            </div>
          </form>
        </CardBody>
      </Card>

      {view === "settimana" ? <WeekView data={data} days={days} /> : null}
      {view === "mese" ? <MonthView data={data} days={days} /> : null}
      {view === "agenda" ? (
        <AgendaView
          data={data}
          teams={teamOptions}
          canMove={can(user.role, "pianificazione.modifica")}
          canOverride={can(user.role, "override.conflitti")}
        />
      ) : null}
      {view === "squadra" ? (
        <TimelineView data={data} days={days} groupBy="squadra" />
      ) : null}
      {view === "commessa" ? (
        <TimelineView data={data} days={days} groupBy="commessa" />
      ) : null}
    </>
  );
}
