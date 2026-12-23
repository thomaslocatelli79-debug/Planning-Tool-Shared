/**
 * Disponibilità dichiarata dall'Installatore sui propri team.
 * Riusa TeamAvailability (periodo) e Team.isActive (disattivazione permanente).
 */
export const INSTALLER_AVAILABILITY_ACTIONS = [
  "ATTIVA",
  "INDISPONIBILE",
  "DISATTIVA",
] as const;
export type InstallerAvailabilityAction =
  (typeof INSTALLER_AVAILABILITY_ACTIONS)[number];

export const INSTALLER_AVAILABILITY_LABELS: Record<
  InstallerAvailabilityAction,
  string
> = {
  ATTIVA: "Active",
  INDISPONIBILE: "Unavailable",
  DISATTIVA: "Deactivate",
};

export function asInstallerAvailabilityAction(
  value: string | null | undefined,
): InstallerAvailabilityAction | null {
  if (
    value === "ATTIVA" ||
    value === "INDISPONIBILE" ||
    value === "DISATTIVA"
  ) {
    return value;
  }
  return null;
}

/** Mappa l'azione Installatore sullo status TeamAvailability esistente. */
export function availabilityStatusForAction(
  action: InstallerAvailabilityAction,
): "DISPONIBILE" | "NON_DISPONIBILE" {
  return action === "ATTIVA" ? "DISPONIBILE" : "NON_DISPONIBILE";
}

export type ImpactedAllocation = {
  assignmentId: string;
  projectId: string;
  projectCode: string;
  startDate: Date;
  endDate: Date;
  plannerId: string | null;
};

export function confirmImpactRequired(params: {
  action: InstallerAvailabilityAction;
  impactedCount: number;
}): boolean {
  if (params.action === "ATTIVA") return false;
  return params.impactedCount > 0;
}

export function operationalConflictReason(params: {
  action: InstallerAvailabilityAction;
  weekKey: string;
}): string {
  if (params.action === "DISATTIVA") {
    return `DISATTIVA:${params.weekKey}`;
  }
  return `INDISPONIBILE:${params.weekKey}`;
}

export function installerAvailabilityAuditSummary(params: {
  teamCode: string;
  weekKey: string;
  previous: string;
  next: InstallerAvailabilityAction;
  impactedCount: number;
}): string {
  return `${params.teamCode} settimana ${params.weekKey}: ${params.previous} → ${params.next} (allocazioni coinvolte: ${params.impactedCount})`;
}
