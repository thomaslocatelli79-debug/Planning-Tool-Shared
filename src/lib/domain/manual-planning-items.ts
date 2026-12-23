/**
 * Annullamento di elementi inseriti a mano nel Planning:
 * Ritorno, Snag, blocco capacità (Ferie/Indisponibile/…).
 * Non confondere con: availability settimanale Installer, né PlanningAssignment.
 */

export const CANCELABLE_RETURN_STATUSES = [
  "DA_PIANIFICARE",
  "PIANIFICATO",
  "IN_CORSO",
] as const;

export type CancelableReturnStatus = (typeof CANCELABLE_RETURN_STATUSES)[number];

export function canCancelPlannedReturn(input: {
  status: string;
  deletedAt?: Date | string | null;
}): { ok: true } | { ok: false; reason: string } {
  if (input.deletedAt) {
    return { ok: false, reason: "This item has already been removed." };
  }
  if (input.status === "ANNULLATO") {
    return { ok: false, reason: "Already cancelled." };
  }
  if (input.status === "COMPLETATO") {
    return {
      ok: false,
      reason: "A completed Return Visit or Snag cannot be cancelled as a mistaken entry.",
    };
  }
  if (
    !(CANCELABLE_RETURN_STATUSES as readonly string[]).includes(input.status)
  ) {
    return { ok: false, reason: "This status cannot be cancelled." };
  }
  return { ok: true };
}

export function countsTowardReturnKpi(input: {
  type: string;
  status?: string | null;
  deletedAt?: Date | string | null;
}): boolean {
  if (input.deletedAt) return false;
  if (input.status === "ANNULLATO") return false;
  return input.type === "RITORNO" || input.type === "SNAG";
}

export function countOperationalReturns(
  rows: Array<{ type: string; status?: string | null; deletedAt?: Date | string | null }>,
): { returnsCount: number; snagCount: number } {
  const active = rows.filter((row) => countsTowardReturnKpi(row));
  return {
    returnsCount: active.filter((row) => row.type === "RITORNO").length,
    snagCount: active.filter((row) => row.type === "SNAG").length,
  };
}

export function canRemoveCapacityBlock(input: {
  status: string;
  deletedAt?: Date | string | null;
}): { ok: true } | { ok: false; reason: string } {
  if (input.deletedAt) {
    return { ok: false, reason: "Block already removed." };
  }
  if (input.status !== "NON_DISPONIBILE") {
    return {
      ok: false,
      reason:
        "This is not a matrix capacity block. Weekly Installer availability is set back to Active from the Availability page.",
    };
  }
  return { ok: true };
}

export function shouldAnnulLinkedIssue(input: {
  issueStatus: string;
  followUpType?: string | null;
  returnType: string;
}): boolean {
  if (input.issueStatus !== "APERTO" && input.issueStatus !== "IN_GESTIONE") {
    return false;
  }
  if (!input.followUpType) return false;
  return input.followUpType === input.returnType;
}

export type CapacityHoldKind = "ASSEGNAZIONE" | "RITORNO" | "PREPLANNING" | "INDISPONIBILITA";

export function capacityHoldCounts(holds: Array<{ kind: CapacityHoldKind; id?: string }>, exclude?: {
  kind: CapacityHoldKind;
  id: string;
}): number {
  return holds.filter((hold) => {
    if (!exclude) return true;
    if (hold.kind !== exclude.kind) return true;
    return hold.id !== exclude.id;
  }).length;
}
