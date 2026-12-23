/**
 * Sincronizzazione data/durata tra più PlanningAssignment ATTIVA
 * della stessa commessa. Le allocazioni restano distinte (ADD_RESOURCE).
 */
export const TEAM_SYNC_SCOPES = ["CURRENT", "ALL", "SELECTED"] as const;
export type TeamSyncScope = (typeof TEAM_SYNC_SCOPES)[number];

export type SiblingAllocation = {
  id: string;
  teamId: string;
  teamCode: string;
  teamName: string;
  supplierId?: string | null;
  supplierName?: string | null;
  startDate: Date;
  endDate: Date;
  durationDays: number;
  technicians: number;
  allocationKind?: string | null;
};

export function isDateOrDurationChange(params: {
  oldStart: Date;
  oldEnd: Date;
  oldDuration: number;
  newStart: Date;
  newEnd: Date;
  newDuration: number;
}): boolean {
  return (
    params.oldStart.getTime() !== params.newStart.getTime() ||
    params.oldEnd.getTime() !== params.newEnd.getTime() ||
    params.oldDuration !== params.newDuration
  );
}

export function needsMultiTeamSyncChoice(params: {
  allocationMode: string;
  siblingCount: number;
  dateOrDurationChanged: boolean;
}): boolean {
  if (params.allocationMode !== "MOVE") return false;
  if (!params.dateOrDurationChanged) return false;
  return params.siblingCount > 1;
}

export function parseSelectedAssignmentIds(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/[,\s]+/)
    .map((id) => id.trim())
    .filter(Boolean);
}

/**
 * Risolve le allocazioni da aggiornare. La squadra corrente è sempre inclusa.
 * Scope CURRENT = solo quella; ALL = tutte le ATTIVA; SELECTED = corrente + scelte.
 */
export function resolveSyncTargets(params: {
  scope: TeamSyncScope;
  currentId: string;
  siblings: SiblingAllocation[];
  selectedIds: string[];
}): SiblingAllocation[] {
  const byId = new Map(params.siblings.map((row) => [row.id, row]));
  const current = byId.get(params.currentId);
  if (!current) return [];

  if (params.scope === "CURRENT") return [current];
  if (params.scope === "ALL") return params.siblings;

  const selected = new Set([params.currentId, ...params.selectedIds]);
  const targets = params.siblings.filter((row) => selected.has(row.id));
  if (!targets.some((row) => row.id === params.currentId)) {
    return [current, ...targets];
  }
  return targets;
}

export function siblingChoiceLabel(row: SiblingAllocation): string {
  const supplier = row.supplierName?.trim();
  if (supplier) return `${row.teamCode} / ${row.teamName} (${supplier})`;
  return `${row.teamCode} / ${row.teamName}`;
}

export type MultiTeamConflict = {
  teamId: string;
  teamCode: string;
  teamName: string;
  startDate: Date;
  endDate: Date;
  reason: string;
  conflictingProjectCode: string;
};

export function formatMultiTeamConflictMessage(conflicts: MultiTeamConflict[]): string {
  if (conflicts.length === 0) return "Conflitto di capacità su una delle squadre.";
  const lines = [
    "Impossibile applicare le modifiche a tutte le squadre selezionate.",
    "Nessuna allocazione è stata modificata.",
    "",
    ...conflicts.map((c) => {
      const when = c.startDate.getTime() === c.endDate.getTime()
        ? formatItDay(c.startDate)
        : `${formatItDay(c.startDate)} → ${formatItDay(c.endDate)}`;
      return `• Squadra ${c.teamCode} — ${c.teamName}: ${c.reason} (${c.conflictingProjectCode}) il ${when}`;
    }),
  ];
  return lines.join("\n");
}

function formatItDay(value: Date): string {
  const dd = String(value.getDate()).padStart(2, "0");
  const mm = String(value.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${value.getFullYear()}`;
}
