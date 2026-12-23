/**
 * Completamento automatico commessa (lazy, deterministico).
 * Non è un cron: si ricalcola sulle mutazioni planning e sulla scheda commessa.
 */

export const DEFAULT_COMPLETION_DELAY_HOURS = 24;

const ACTIVE_ASSIGNMENT = new Set(["ATTIVA"]);
const ACTIVE_PREPLANNING = new Set([
  "BOZZA_PREPLANNING",
  "PREPLANNED",
  "DA_CONFERMARE",
]);
const ACTIVE_RETURN = new Set(["DA_PIANIFICARE", "PIANIFICATO", "IN_CORSO"]);
const CLOSED_PROJECT = new Set(["ANNULLATA", "ARCHIVIATA"]);

export type PlannedEntityEnd = {
  kind: "ASSIGNMENT" | "PREPLANNING" | "RETURN" | "SNAG" | "OTHER";
  status: string;
  endDate: Date | null;
  startDate?: Date | null;
  cancelled?: boolean;
  deleted?: boolean;
};

export type CompletionDecision =
  | { action: "NONE" }
  | { action: "COMPLETE"; lastEnd: Date; dueAt: Date }
  | { action: "REOPEN"; reason: "ACTIVE_INTERVENTION" };

function isActiveEntity(row: PlannedEntityEnd, _now: Date): boolean {
  if (row.deleted || row.cancelled) return false;
  if (row.kind === "ASSIGNMENT") {
    return ACTIVE_ASSIGNMENT.has(row.status);
  }
  if (row.kind === "PREPLANNING") {
    return ACTIVE_PREPLANNING.has(row.status);
  }
  if (row.kind === "RETURN" || row.kind === "SNAG" || row.kind === "OTHER") {
    return ACTIVE_RETURN.has(row.status);
  }
  return false;
}

function entityEnd(row: PlannedEntityEnd): Date | null {
  if (row.endDate) return row.endDate;
  return row.startDate ?? null;
}

export function completionDueAt(lastEnd: Date, delayHours: number): Date {
  const hours = Number.isFinite(delayHours) ? Math.max(0, delayHours) : DEFAULT_COMPLETION_DELAY_HOURS;
  return new Date(lastEnd.getTime() + hours * 60 * 60 * 1000);
}

/**
 * Completa solo se non esiste alcun intervento attivo presente o futuro
 * e il delay da max(endDate) è scaduto.
 */
export function decideProjectCompletion(params: {
  projectStatus: string;
  entities: PlannedEntityEnd[];
  delayHours: number;
  now?: Date;
}): CompletionDecision {
  if (CLOSED_PROJECT.has(params.projectStatus)) return { action: "NONE" };

  const now = params.now ?? new Date();
  const active = params.entities.filter((row) => isActiveEntity(row, now));
  const stillOpen = active.filter((row) => {
    const end = entityEnd(row);
    if (!end) return true;
    return end.getTime() >= now.getTime();
  });

  if (stillOpen.length > 0) {
    if (params.projectStatus === "COMPLETATA") {
      return { action: "REOPEN", reason: "ACTIVE_INTERVENTION" };
    }
    return { action: "NONE" };
  }

  const ends = active
    .map((row) => entityEnd(row))
    .filter((d): d is Date => Boolean(d));
  if (ends.length === 0) {
    return { action: "NONE" };
  }

  const lastEnd = new Date(Math.max(...ends.map((d) => d.getTime())));
  const dueAt = completionDueAt(lastEnd, params.delayHours);
  if (now.getTime() < dueAt.getTime()) {
    return { action: "NONE" };
  }

  if (params.projectStatus === "COMPLETATA") {
    return { action: "NONE" };
  }

  return { action: "COMPLETE", lastEnd, dueAt };
}
