import Link from "next/link";
import { addDays, format, startOfWeek } from "date-fns";
import { enGB } from "date-fns/locale";
import { requireReadyUser } from "@/lib/auth/guard";
import { can } from "@/lib/domain/permissions";
import { isInstallerRole } from "@/lib/domain/enums";
import { prisma } from "@/lib/db";
import { loadPlanningMatrix } from "@/lib/services/matrix";
import { loadOperationalInbox } from "@/lib/services/inbox";
import { toDay, WEEK_OPTIONS } from "@/lib/utils/dates";
import { DEFAULT_PLANNING_WEEKS } from "@/lib/constants";
import { PageHeader, Panel, StatItem } from "@/components/ui";
import { PlanningMatrixBoard } from "@/components/domain/planning-matrix";
import { MobilePlanningAgenda } from "@/components/domain/mobile-planning-agenda";
import { loadWorkCard } from "@/lib/services/work-card";
import { formatTeamIdentity } from "@/lib/domain/team-identity";
import { PlanningFocusBanner } from "@/components/domain/planning-focus-banner";
import {
  buildPlanningFocusRevealHref,
  isPlanningFocusArrival,
  isPlanningFocusCellVisible,
  planningFocusHasHidingFilters,
} from "@/lib/domain/planning-focus";

type Search = {
  data?: string;
  settimane?: string;
  fornitore?: string;
  squadra?: string;
  planner?: string;
  regione?: string;
  area?: string;
  stato?: string;
  priorita?: string;
  cliente?: string;
  vista?: string;
  progetto?: string;
  problemi?: string;
  preplanning?: string;
  greenlight?: string;
  ritorni?: string;
  conferma?: string;
  full?: string;
  focusDate?: string;
  focusTeam?: string;
  focusAssignment?: string;
  focusMissing?: string;
  focusReveal?: string;
};

export default async function PlanningPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const user = await requireReadyUser();
  const sp = await searchParams;

  const weeks = Math.min(
    Math.max(Number(sp.settimane ?? DEFAULT_PLANNING_WEEKS) || DEFAULT_PLANNING_WEEKS, 1),
    8,
  );
  const baseDate = sp.data ? toDay(sp.data) : startOfWeek(new Date(), WEEK_OPTIONS);
  const prev = addDays(baseDate, -7 * weeks);
  const next = addDays(baseDate, 7 * weeks);

  // Installatore: ignora fornitore da URL
  const supplierFilter = isInstallerRole(user.role)
    ? undefined
    : sp.fornitore || undefined;

  const vista = sp.vista ?? "";
  const revealFocus = sp.focusReveal === "1";
  const filters = revealFocus
    ? {
        supplierId: supplierFilter,
      }
    : {
        supplierId: supplierFilter,
        teamId: sp.squadra || undefined,
        plannerId: sp.planner || undefined,
        region: sp.regione || undefined,
        macroArea: sp.area || undefined,
        status: sp.stato || undefined,
        priority: sp.priorita || undefined,
        customer: sp.cliente || undefined,
        soloProblemi: sp.problemi === "1" || vista === "ritorni",
        soloPreplanning: sp.preplanning === "1" || vista === "preplanning",
        soloGreenLight: sp.greenlight === "1",
        soloRitorni: sp.ritorni === "1" || vista === "ritorni",
        soloDaConfermare: sp.conferma === "1" || vista === "da-confermare",
        soloSenzaSquadra: vista === "senza-squadra",
        readinessIncompleta: vista === "readiness",
        vista,
      };

  const [matrix, inbox, projects, suppliers, planners] = await Promise.all([
    loadPlanningMatrix({
      user,
      from: baseDate,
      weeks,
      filters,
    }),
    loadOperationalInbox(user),
    prisma.project.findMany({
      where: {
        deletedAt: null,
        status: { notIn: ["ANNULLATA", "ARCHIVIATA"] },
        ...(isInstallerRole(user.role) && user.supplierId
          ? { supplierId: user.supplierId }
          : {}),
      },
      select: { id: true, code: true, title: true, supplierId: true },
      orderBy: { code: "asc" },
      take: 200,
    }),
    isInstallerRole(user.role)
      ? Promise.resolve([])
      : prisma.supplier.findMany({
          where: { deletedAt: null, isActive: true },
          select: { id: true, code: true, name: true },
          orderBy: { name: "asc" },
        }),
    isInstallerRole(user.role)
      ? Promise.resolve([])
      : prisma.user.findMany({
          where: {
            deletedAt: null,
            isActive: true,
            role: { in: ["PLANNER", "OPERATIONS_MANAGER"] },
          },
          select: { id: true, fullName: true },
          orderBy: { fullName: "asc" },
        }),
  ]);

  const serialized = {
    ...matrix,
    from: matrix.from,
    to: matrix.to,
    days: matrix.days.map((d) => ({
      ...d,
      date: d.date,
    })),
    blocks: matrix.blocks.map((b) => ({
      ...b,
      startDate: b.startDate,
      endDate: b.endDate,
    })),
    unassigned: matrix.unassigned.map((b) => ({
      ...b,
      startDate: b.startDate,
      endDate: b.endDate,
    })),
    holidays: matrix.holidays,
  };

  const fullView = sp.full === "1";

  const qs = (extra: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const merged: Record<string, string | undefined> = {
      data: format(baseDate, "yyyy-MM-dd"),
      settimane: String(weeks),
      fornitore: supplierFilter,
      squadra: sp.squadra,
      planner: sp.planner,
      regione: sp.regione,
      area: sp.area,
      stato: sp.stato,
      priorita: sp.priorita,
      cliente: sp.cliente,
      vista: sp.vista,
      full: fullView ? "1" : undefined,
      ...extra,
    };
    for (const [k, v] of Object.entries(merged)) {
      if (v) params.set(k, v);
    }
    return `/planning?${params.toString()}`;
  };

  const canCreate = can(user.role, "preplanning.crea");
  const installer = isInstallerRole(user.role);
  const canCambiaPlanning =
    can(user.role, "pianificazione.modifica") &&
    (user.role === "ADMIN" ||
      user.role === "OPERATIONS_MANAGER" ||
      user.role === "PLANNER");
  const canManageReturns = can(user.role, "ritorni.gestisci") && !installer;
  const canOverride = can(user.role, "override.conflitti");
  const canPrepareCustomerMail =
    can(user.role, "contatto_cliente.registra") && !installer;

  const focusCell =
    sp.progetto && sp.focusDate && sp.focusTeam
      ? {
          kind: "cell" as const,
          projectId: sp.progetto,
          assignmentId: sp.focusAssignment ?? "",
          date: sp.focusDate,
          teamId: sp.focusTeam,
          teamCode: null,
          weekStart: format(baseDate, "yyyy-MM-dd"),
        }
      : null;
  const focusVisible = focusCell
    ? isPlanningFocusCellVisible({
        projectId: focusCell.projectId,
        date: focusCell.date,
        teamId: focusCell.teamId,
        blocks: matrix.blocks,
      })
    : false;
  const hidingFilters = planningFocusHasHidingFilters(sp);
  const focusBanner =
    sp.focusMissing === "1" ? (
      <PlanningFocusBanner tone="info">
        No official planning to highlight. The matrix is open on the
        current period.
      </PlanningFocusBanner>
    ) : focusCell && !focusVisible ? (
      <PlanningFocusBanner
        tone="warn"
        actionHref={
          !revealFocus && hidingFilters
            ? buildPlanningFocusRevealHref(focusCell)
            : undefined
        }
        actionLabel="Show this project"
      >
        {revealFocus
          ? "The project is not visible in this period or with the current profile."
          : hidingFilters
            ? "The project is not visible with the current filters. Filters are not changed permanently."
            : "The project is not visible in the current period or view."}
      </PlanningFocusBanner>
    ) : null;

  const focusArrival = isPlanningFocusArrival(sp);
  let initialWorkCard = null;
  if (sp.progetto && !focusArrival) {
    try {
      initialWorkCard = await loadWorkCard(user, sp.progetto);
    } catch {
      initialWorkCard = null;
    }
  }

  // Il deep-link di focus evidenzia la cella e non apre il pannello.
  // Un link con solo `progetto` resta un'apertura esplicita della Scheda.
  const matrixBoard = (
    <>
      {focusBanner}
      <div className={fullView ? "block" : "hidden lg:block"}>
        <PlanningMatrixBoard
          data={serialized}
          projects={projects}
          canCreate={canCreate}
          selectedProjectId={focusArrival ? null : sp.progetto}
          focusDate={sp.focusDate}
          focusTeamId={sp.focusTeam}
          focusProjectId={sp.progetto}
          isInstaller={installer}
          initialWorkCard={initialWorkCard}
          canCambiaPlanning={canCambiaPlanning}
          canOverride={canOverride}
          canManageReturns={canManageReturns}
          canPrepareCustomerMail={canPrepareCustomerMail}
        />
      </div>
      <div className="lg:hidden">
        <MobilePlanningAgenda
          data={serialized}
          isInstaller={installer}
          initialWorkCard={null}
          deepLinkProjectId={focusArrival ? null : sp.progetto}
          canCambiaPlanning={canCambiaPlanning}
          canOverride={canOverride}
          canManageReturns={canManageReturns}
          canPrepareCustomerMail={canPrepareCustomerMail}
        />
      </div>
    </>
  );

  if (fullView) {
    return <div className="space-y-2">{matrixBoard}</div>;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Planning"
        description="Control tower: days × crews. Preplanning in amber, confirmed in green, return visits in red."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href={qs({ full: "1" })}
              className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
            >
              Full view
            </Link>
            <Link
              href="/da-fare"
              className="inline-flex min-h-11 items-center rounded-lg bg-amber-500 px-3 text-sm font-semibold text-amber-950"
            >
              To-do ({inbox.items.length})
            </Link>
            {!installer ? (
              <Link
                href="/commesse/nuova"
                className="inline-flex min-h-11 items-center rounded-lg bg-brand-700 px-3 text-sm font-semibold text-white"
              >
                New Project
              </Link>
            ) : null}
            <Link
              href="/kpi"
              className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
            >
              Report
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-6">
        <StatItem label="Capacity days" value={String(matrix.capacity.totalCapacityDays)} />
        <StatItem label="Planned" value={String(matrix.capacity.plannedDays)} />
        <StatItem label="Preplanning" value={String(matrix.capacity.preplannedDays)} tone="giallo" />
        <StatItem label="Confirmed" value={String(matrix.capacity.confirmedDays)} tone="verde" />
        <StatItem
          label="Utilisation"
          value={`${matrix.capacity.saturationPercent}%`}
          tone={
            matrix.capacity.saturationPercent >= 100
              ? "rosso"
              : matrix.capacity.saturationPercent >= 80
                ? "giallo"
                : "verde"
          }
        />
        <StatItem
          label="Conflicts"
          value={String(matrix.capacity.conflicts)}
          tone={matrix.capacity.conflicts > 0 ? "rosso" : "grigio"}
        />
      </div>

      {installer ? (
        <Panel tone="blu" className="text-sm">
          View filtered to your supplier. You cannot see crews or projects of
          other installers.
        </Panel>
      ) : null}

      <form
        method="get"
        className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3"
      >
        <label className="text-sm">
          <span className="font-medium">From</span>
          <input
            type="date"
            name="data"
            defaultValue={format(baseDate, "yyyy-MM-dd")}
            className="mt-1 block rounded-lg border border-slate-300 px-2 py-1.5"
          />
        </label>
        <label className="text-sm">
          <span className="font-medium">Weeks</span>
          <select
            name="settimane"
            defaultValue={String(weeks)}
            className="mt-1 block rounded-lg border border-slate-300 px-2 py-1.5"
          >
            {[1, 2, 4, 8].map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </label>
        {!installer ? (
          <label className="text-sm">
            <span className="font-medium">Supplier</span>
            <select
              name="fornitore"
              defaultValue={sp.fornitore ?? ""}
              className="mt-1 block max-w-[12rem] rounded-lg border border-slate-300 px-2 py-1.5"
            >
              <option value="">All</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="text-sm">
          <span className="font-medium">Crew</span>
          <select
            name="squadra"
            defaultValue={sp.squadra ?? ""}
            className="mt-1 block max-w-[12rem] rounded-lg border border-slate-300 px-2 py-1.5"
          >
            <option value="">All</option>
            {matrix.teams.map((t) => (
              <option key={t.id} value={t.id}>
                {formatTeamIdentity({
                  supplierName: t.supplierName,
                  teamName: t.name,
                  teamCode: t.code,
                })}
              </option>
            ))}
          </select>
        </label>
        {!installer ? (
          <label className="text-sm">
            <span className="font-medium">Planner</span>
            <select
              name="planner"
              defaultValue={sp.planner ?? ""}
              className="mt-1 block max-w-[12rem] rounded-lg border border-slate-300 px-2 py-1.5"
            >
              <option value="">All</option>
              {planners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="text-sm">
          <span className="font-medium">Priority</span>
          <select
            name="priorita"
            defaultValue={sp.priorita ?? ""}
            className="mt-1 block rounded-lg border border-slate-300 px-2 py-1.5"
          >
            <option value="">All</option>
            <option value="CRITICA">Critical</option>
            <option value="ALTA">High</option>
            <option value="NORMALE">Normal</option>
            <option value="BASSA">Low</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="font-medium">Customer</span>
          <input
            type="text"
            name="cliente"
            defaultValue={sp.cliente ?? ""}
            className="mt-1 block rounded-lg border border-slate-300 px-2 py-1.5"
          />
        </label>
        <input type="hidden" name="vista" value={vista} />
        <button
          type="submit"
          className="min-h-10 rounded-lg bg-slate-800 px-3 text-sm font-semibold text-white"
        >
          Apply
        </button>
        <Link
          href={qs({ data: format(prev, "yyyy-MM-dd") })}
          className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
        >
          ← Previous period
        </Link>
        <Link
          href={qs({
            data: format(startOfWeek(new Date(), WEEK_OPTIONS), "yyyy-MM-dd"),
          })}
          className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
        >
          Today
        </Link>
        <Link
          href={qs({ data: format(next, "yyyy-MM-dd") })}
          className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
        >
          Next period →
        </Link>
      </form>

      <div className="flex flex-wrap gap-2 text-xs">
        {[
          ["", "All"],
          ["da-confermare", "To confirm"],
          ["preplanning", "Preplanning 8 wks"],
          ["ritorni", "Return visits and snags"],
          ["senza-squadra", "Without a crew"],
          ["readiness", "Incomplete readiness"],
        ].map(([v, label]) => (
          <Link
            key={v || "all"}
            href={qs({
              vista: v || undefined,
              settimane: v === "preplanning" ? "8" : String(weeks),
            })}
            className={
              vista === v
                ? "rounded-full bg-brand-700 px-3 py-1.5 font-semibold text-white"
                : "rounded-full bg-slate-200 px-3 py-1.5 font-medium text-slate-800"
            }
          >
            {label}
          </Link>
        ))}
      </div>

      <p className="text-xs text-slate-500">
        Period {format(matrix.from, "d MMM", { locale: enGB })} –{" "}
        {format(matrix.to, "d MMM yyyy", { locale: enGB })} · {matrix.teams.length}{" "}
        crews · {matrix.blocks.length} blocks
      </p>

      {matrixBoard}
    </div>
  );
}
