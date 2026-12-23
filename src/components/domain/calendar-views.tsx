/**
 * Viste del calendario condiviso: settimana, mese, agenda, per squadra e per
 * commessa. Card compatte, giorni non disponibili evidenziati, conflitti sempre
 * visibili.
 */
import Link from "next/link";
import { AlertTriangle, Ban } from "lucide-react";
import type {
  CalendarData,
  CalendarItem,
  CalendarUnavailability,
} from "@/lib/services/calendar";
import { hasOverlap } from "@/lib/services/calendar";
import { AVAILABILITY_STATUS_LABELS, PRIORITY_LABELS } from "@/lib/domain/labels";
import { asPriority } from "@/lib/domain/coerce";
import { Badge, Card, CardBody, EmptyState, TableWrapper, Td, Th } from "@/components/ui";
import {
  GreenLightBadge,
  PlanningStatusBadge,
  ReadinessBadge,
} from "@/components/domain/status-badges";
import { MovePlanningForm } from "@/components/domain/move-planning-form";
import { cn } from "@/lib/utils/cn";
import {
  formatDay,
  formatDayShort,
  formatRange,
  rangesOverlap,
  toDateInputValue,
  toDay,
} from "@/lib/utils/dates";

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function dayLabel(date: Date): string {
  const index = (date.getDay() + 6) % 7;
  return `${DAY_NAMES[index]} ${date.getDate()}`;
}

function unavailabilityFor(
  unavailabilities: CalendarUnavailability[],
  teamId: string,
  day: Date,
): CalendarUnavailability | undefined {
  return unavailabilities.find(
    (row) => row.teamId === teamId && rangesOverlap(day, day, row.startDate, row.endDate),
  );
}

function itemsFor(items: CalendarItem[], teamId: string, day: Date): CalendarItem[] {
  return items.filter(
    (item) =>
      item.teamId === teamId && rangesOverlap(day, day, item.startDate, item.endDate),
  );
}

/** Card compatta usata nelle celle del calendario. */
function ItemChip({
  item,
  conflict,
}: {
  item: CalendarItem;
  conflict: boolean;
}) {
  return (
    <Link
      href={`/commesse/${item.projectId}?sezione=pianificazione`}
      className={cn(
        "block rounded-md border-l-4 bg-white px-2 py-1.5 text-xs shadow-sm hover:bg-slate-50",
        conflict ? "border-rose-500 ring-1 ring-rose-300" : "border-slate-300",
      )}
      style={conflict ? undefined : { borderLeftColor: item.teamColor }}
      title={`${item.projectCode} - ${item.customerName} - ${item.city}`}
    >
      <span className="block font-bold text-slate-900">{item.projectCode}</span>
      <span className="block truncate text-slate-700">{item.city}</span>
      <span className="mt-0.5 flex flex-wrap items-center gap-1">
        {conflict ? (
          <span className="inline-flex items-center gap-0.5 font-bold text-rose-700">
            <AlertTriangle className="size-3" aria-hidden="true" />
            conflict
          </span>
        ) : null}
        {!item.greenLight ? (
          <span className="font-semibold text-amber-700">no GL</span>
        ) : null}
        {item.blockingCount > 0 ? (
          <span className="font-semibold text-rose-700">
            {item.blockingCount} blocks
          </span>
        ) : null}
      </span>
    </Link>
  );
}

export function WeekView({
  data,
  days,
}: {
  data: CalendarData;
  days: Date[];
}) {
  if (data.teams.length === 0) {
    return <EmptyState title="No crews to show" />;
  }

  return (
    <Card>
      <CardBody className="px-0 py-0">
        <TableWrapper caption="Weekly calendar by crew">
          <thead>
            <tr>
              <Th className="sticky left-0 z-10 bg-slate-50">Crew</Th>
              {days.map((day) => (
                <Th key={day.toISOString()} align="center">
                  {dayLabel(day)}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.teams.map((team) => (
              <tr key={team.id}>
                <Td className="sticky left-0 z-10 bg-white">
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="size-3 shrink-0 rounded-full"
                      style={{ backgroundColor: team.color }}
                    />
                    <span>
                      <span className="block font-bold text-slate-900">{team.code}</span>
                      <span className="block text-xs text-slate-500">
                        {team.name} - {team.baseCity}
                      </span>
                    </span>
                  </span>
                </Td>
                {days.map((day) => {
                  const dayItems = itemsFor(data.items, team.id, day);
                  const unavailable = unavailabilityFor(
                    data.unavailabilities,
                    team.id,
                    day,
                  );
                  return (
                    <td
                      key={day.toISOString()}
                      className={cn(
                        "min-w-32 border-b border-l border-slate-100 p-1 align-top",
                        unavailable?.status === "NON_DISPONIBILE"
                          ? "bg-slate-200/70"
                          : unavailable?.status === "PARZIALE"
                            ? "bg-amber-50"
                            : "",
                      )}
                    >
                      {unavailable ? (
                        <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
                          <Ban className="size-3" aria-hidden="true" />
                          {AVAILABILITY_STATUS_LABELS[unavailable.status]}
                        </p>
                      ) : null}
                      <div className="space-y-1">
                        {dayItems.map((item) => (
                          <ItemChip
                            key={item.assignmentId}
                            item={item}
                            conflict={hasOverlap(data.items, item)}
                          />
                        ))}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </TableWrapper>
      </CardBody>
    </Card>
  );
}

export function MonthView({ data, days }: { data: CalendarData; days: Date[] }) {
  // Allinea la griglia al lunedi'.
  const first = days[0] ?? toDay(new Date());
  const leading = (first.getDay() + 6) % 7;

  return (
    <Card>
      <CardBody>
        <div className="grid grid-cols-7 gap-1">
          {DAY_NAMES.map((name) => (
            <p
              key={name}
              className="pb-1 text-center text-xs font-bold uppercase text-slate-500"
            >
              {name}
            </p>
          ))}
          {Array.from({ length: leading }).map((_, index) => (
            <div key={`empty-${index}`} className="min-h-24 rounded-lg bg-slate-50" />
          ))}
          {days.map((day) => {
            const dayItems = data.items.filter((item) =>
              rangesOverlap(day, day, item.startDate, item.endDate),
            );
            return (
              <div
                key={day.toISOString()}
                className="min-h-24 rounded-lg border border-slate-200 bg-white p-1"
              >
                <p className="mb-1 text-xs font-bold text-slate-600">
                  {day.getDate()}
                </p>
                <div className="space-y-1">
                  {dayItems.slice(0, 3).map((item) => (
                    <ItemChip
                      key={item.assignmentId}
                      item={item}
                      conflict={hasOverlap(data.items, item)}
                    />
                  ))}
                  {dayItems.length > 3 ? (
                    <p className="text-xs font-semibold text-slate-500">
                      +{dayItems.length - 3} more
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </CardBody>
    </Card>
  );
}

export function AgendaView({
  data,
  teams,
  canMove,
  canOverride,
}: {
  data: CalendarData;
  teams: Array<{ id: string; code: string; name: string }>;
  canMove: boolean;
  canOverride: boolean;
}) {
  const items = [...data.items].sort(
    (a, b) => a.startDate.getTime() - b.startDate.getTime(),
  );

  if (items.length === 0) {
    return (
      <EmptyState
        title="No activities in this period"
        description="Change the period or filters to see other activities."
      />
    );
  }

  return (
    <ul className="space-y-3">
      {items.map((item) => {
        const conflict = hasOverlap(data.items, item);
        return (
          <li key={item.assignmentId}>
            <Card>
              <CardBody className="space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/commesse/${item.projectId}?sezione=pianificazione`}
                      className="text-base font-bold text-brand-700 underline"
                    >
                      {item.projectCode} - {item.customerName}
                    </Link>
                    <p className="text-sm text-slate-700">
                      {item.title} - {item.city} ({item.province})
                    </p>
                    <p className="text-sm text-slate-700">
                      {formatRange(item.startDate, item.endDate)} - {item.durationDays}{" "}
                      days, {item.technicians} technicians - crew {item.teamCode}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <PlanningStatusBadge status={item.planningStatus} />
                    <ReadinessBadge
                      percent={item.readinessPercent}
                      blocking={item.blockingCount}
                      overall={item.readinessStatus}
                    />
                    <GreenLightBadge greenLight={item.greenLight} />
                    <Badge tone="grigio">
                      {PRIORITY_LABELS[asPriority(item.priority)]}
                    </Badge>
                    {item.openIssues > 0 ? (
                      <Badge tone="rosso">{item.openIssues} issues</Badge>
                    ) : null}
                    {conflict ? <Badge tone="rosso">Overlap</Badge> : null}
                  </div>
                </div>

                {canMove ? (
                  <MovePlanningForm
                    projectId={item.projectId}
                    projectCode={item.projectCode}
                    teams={teams}
                    canOverride={canOverride}
                    preferCambiaPlanning={
                      item.greenLight ||
                      item.planningStatus === "CONFERMATA" ||
                      item.planningStatus === "IN_CORSO"
                    }
                    customerStatus={null}
                    installerConfirmed={false}
                    greenLight={item.greenLight}
                    durationDays={item.durationDays}
                    technicians={item.technicians}
                    current={{
                      teamId: item.teamId,
                      startDate: toDateInputValue(item.startDate),
                      endDate: toDateInputValue(item.endDate),
                    }}
                  />
                ) : null}
              </CardBody>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}

/** Vista a barre: una riga per squadra o per commessa. */
export function TimelineView({
  data,
  days,
  groupBy,
}: {
  data: CalendarData;
  days: Date[];
  groupBy: "squadra" | "commessa";
}) {
  const rows =
    groupBy === "squadra"
      ? data.teams.map((team) => ({
          id: team.id,
          label: team.code,
          sublabel: `${team.name} - ${team.baseCity}`,
          color: team.color,
          items: data.items.filter((item) => item.teamId === team.id),
        }))
      : [
          ...new Map(
            data.items.map((item) => [
              item.projectId,
              {
                id: item.projectId,
                label: item.projectCode,
                sublabel: `${item.customerName} - ${item.city}`,
                color: item.teamColor,
                items: data.items.filter((other) => other.projectId === item.projectId),
              },
            ]),
          ).values(),
        ];

  if (rows.length === 0) {
    return <EmptyState title="No data in the selected period" />;
  }

  return (
    <Card>
      <CardBody className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {formatDay(days[0])} - {formatDay(days[days.length - 1])}
        </p>
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.id} className="rounded-lg border border-slate-200 p-2">
              <p className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <span
                  aria-hidden="true"
                  className="size-3 rounded-full"
                  style={{ backgroundColor: row.color }}
                />
                {row.label}
                <span className="font-normal text-slate-500">{row.sublabel}</span>
              </p>
              <div
                className="mt-2 grid gap-px"
                style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
              >
                {days.map((day) => {
                  const dayItems = row.items.filter((item) =>
                    rangesOverlap(day, day, item.startDate, item.endDate),
                  );
                  const unavailable =
                    groupBy === "squadra"
                      ? unavailabilityFor(data.unavailabilities, row.id, day)
                      : undefined;
                  const occupied = dayItems.length > 0;
                  return (
                    <span
                      key={day.toISOString()}
                      title={
                        occupied
                          ? dayItems.map((item) => item.projectCode).join(", ")
                          : unavailable
                            ? AVAILABILITY_STATUS_LABELS[unavailable.status]
                            : formatDayShort(day)
                      }
                      className={cn(
                        "h-7 rounded-sm text-center text-[10px] leading-7",
                        occupied
                          ? "font-bold text-white"
                          : unavailable?.status === "NON_DISPONIBILE"
                            ? "bg-slate-300"
                            : unavailable?.status === "PARZIALE"
                              ? "bg-amber-200"
                              : "bg-slate-100",
                      )}
                      style={occupied ? { backgroundColor: row.color } : undefined}
                    >
                      {day.getDate()}
                    </span>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
        <p className="text-xs text-slate-500">
          Solid colour: planned activity. Dark grey: crew
          unavailable. Amber: partial availability.
        </p>
      </CardBody>
    </Card>
  );
}