/**
 * Deep-link dalla commessa alla cella pianificata.
 * Solo lettura: nessuna scrittura su assignment / planning.
 */
import { format, startOfWeek } from "date-fns";
import { toDay, WEEK_OPTIONS } from "@/lib/utils/dates";
import { DEFAULT_PLANNING_WEEKS } from "@/lib/constants";

export const PLANNING_FOCUS_FILTER_KEYS = [
  "fornitore",
  "squadra",
  "planner",
  "regione",
  "area",
  "stato",
  "priorita",
  "cliente",
  "vista",
  "problemi",
  "preplanning",
  "greenlight",
  "ritorni",
  "conferma",
] as const;

export type PlanningAssignmentRef = {
  id: string;
  status: string;
  startDate: Date | string | null;
  endDate: Date | string | null;
  teamId: string | null;
  teamCode: string | null;
};

export type PlanningFocusCell = {
  kind: "cell";
  projectId: string;
  assignmentId: string;
  date: string;
  teamId: string;
  teamCode: string | null;
  weekStart: string;
};

export type PlanningFocusUnscheduled = {
  kind: "unscheduled";
  projectId: string;
};

export type PlanningFocus = PlanningFocusCell | PlanningFocusUnscheduled;

function isoDay(value: Date | string): string {
  return format(toDay(value), "yyyy-MM-dd");
}

function weekStartIso(value: Date | string): string {
  return format(startOfWeek(toDay(value), WEEK_OPTIONS), "yyyy-MM-dd");
}

/** Prima cella valida: data crescente, poi codice squadra, poi id. */
export function resolvePlanningFocus(
  projectId: string,
  assignments: readonly PlanningAssignmentRef[],
): PlanningFocus {
  const eligible = assignments
    .filter(
      (row) =>
        row.status === "ATTIVA" &&
        row.startDate != null &&
        Boolean(row.teamId?.trim()),
    )
    .slice()
    .sort((a, b) => {
      const byDate = isoDay(a.startDate!).localeCompare(isoDay(b.startDate!));
      if (byDate !== 0) return byDate;
      const byTeam = (a.teamCode ?? "").localeCompare(b.teamCode ?? "", "it");
      if (byTeam !== 0) return byTeam;
      return a.id.localeCompare(b.id);
    });

  const first = eligible[0];
  if (!first?.teamId || !first.startDate) {
    return { kind: "unscheduled", projectId };
  }

  return {
    kind: "cell",
    projectId,
    assignmentId: first.id,
    date: isoDay(first.startDate),
    teamId: first.teamId,
    teamCode: first.teamCode,
    weekStart: weekStartIso(first.startDate),
  };
}

export function buildPlanningFocusHref(
  focus: PlanningFocus,
  extra: Record<string, string | undefined> = {},
): string {
  const params = new URLSearchParams();
  params.set("progetto", focus.projectId);
  if (focus.kind === "unscheduled") {
    params.set("focusMissing", "1");
  } else {
    params.set("data", focus.weekStart);
    params.set("settimane", String(DEFAULT_PLANNING_WEEKS));
    params.set("focusDate", focus.date);
    params.set("focusTeam", focus.teamId);
    params.set("focusAssignment", focus.assignmentId);
  }
  for (const [key, value] of Object.entries(extra)) {
    if (value) params.set(key, value);
  }
  return `/planning?${params.toString()}`;
}

export function buildPlanningFocusRevealHref(focus: PlanningFocusCell): string {
  return buildPlanningFocusHref(focus, { focusReveal: "1" });
}

/**
 * Arrivo dal deep-link della commessa: evidenzia la cella senza aprire il pannello.
 * Un link `/planning?progetto=` senza questi parametri resta un'apertura esplicita.
 */
export function isPlanningFocusArrival(search: {
  focusDate?: string | null;
  focusTeam?: string | null;
  focusMissing?: string | null;
}): boolean {
  if (search.focusMissing === "1") return true;
  return Boolean(search.focusDate?.trim() && search.focusTeam?.trim());
}

export function planningFocusHasHidingFilters(
  search: Record<string, string | undefined>,
): boolean {
  return PLANNING_FOCUS_FILTER_KEYS.some((key) => Boolean(search[key]?.trim()));
}

export function isPlanningFocusCellVisible(input: {
  projectId: string;
  date: string;
  teamId: string;
  blocks: Array<{
    projectId: string;
    teamId: string | null;
    startDate: Date | string;
    endDate: Date | string;
  }>;
}): boolean {
  return input.blocks.some((block) => {
    if (block.projectId !== input.projectId) return false;
    if (block.teamId !== input.teamId) return false;
    const start = isoDay(block.startDate);
    const end = isoDay(block.endDate);
    return start <= input.date && input.date <= end;
  });
}
