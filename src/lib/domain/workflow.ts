/**
 * Transizioni di stato della commessa e del workflow di pianificazione.
 * Le transizioni non ammesse vengono rifiutate lato server.
 */
import type { PlanningStatus, ProjectStatus, Role } from "./enums";
import { isInstallerRole } from "./enums";
import { PROJECT_STATUS_LABELS } from "./labels";

/** Stati raggiungibili da ciascuno stato. */
export const ALLOWED_TRANSITIONS: Record<ProjectStatus, readonly ProjectStatus[]> = {
  BOZZA: ["DA_COMPLETARE", "PRONTA_PER_PROPOSTA", "ANNULLATA"],
  DA_COMPLETARE: ["PRONTA_PER_PROPOSTA", "BOZZA", "ANNULLATA"],
  PRONTA_PER_PROPOSTA: ["PROPOSTA", "DA_COMPLETARE", "ANNULLATA"],
  PROPOSTA: ["CONTROPROPOSTA", "PRECONFERMATA", "PRONTA_PER_PROPOSTA", "ANNULLATA"],
  CONTROPROPOSTA: ["PROPOSTA", "PRECONFERMATA", "PRONTA_PER_PROPOSTA", "ANNULLATA"],
  PRECONFERMATA: ["CONFERMATA", "CONTROPROPOSTA", "PROPOSTA", "ANNULLATA"],
  CONFERMATA: ["GREEN_LIGHT", "PRECONFERMATA", "SOSPESA", "PROPOSTA", "ANNULLATA"],
  GREEN_LIGHT: ["IN_CORSO", "CONFERMATA", "SOSPESA", "ANNULLATA"],
  IN_CORSO: ["COMPLETATA", "SOSPESA", "ANNULLATA"],
  SOSPESA: ["CONFERMATA", "GREEN_LIGHT", "IN_CORSO", "PROPOSTA", "ANNULLATA"],
  COMPLETATA: ["ARCHIVIATA"],
  ANNULLATA: ["ARCHIVIATA", "BOZZA"],
  ARCHIVIATA: [],
};

export type TransitionResult =
  | { allowed: true }
  | { allowed: false; reason: string };

export function canTransition(
  from: ProjectStatus,
  to: ProjectStatus,
): TransitionResult {
  if (from === to) return { allowed: true };
  if (ALLOWED_TRANSITIONS[from].includes(to)) return { allowed: true };
  return {
    allowed: false,
    reason: `Cannot move from "${PROJECT_STATUS_LABELS[from]}" to "${PROJECT_STATUS_LABELS[to]}".`,
  };
}

/** Stati che solo Operations Manager e Admin possono impostare manualmente. */
const RESTRICTED_TARGET_STATUSES: readonly ProjectStatus[] = [
  "ANNULLATA",
  "ARCHIVIATA",
  "SOSPESA",
];

export function canSetStatus(role: Role, to: ProjectStatus): boolean {
  if (role === "VIEWER" || isInstallerRole(role)) return false;
  if (RESTRICTED_TARGET_STATUSES.includes(to)) {
    return role === "ADMIN" || role === "OPERATIONS_MANAGER";
  }
  return true;
}

/** Stato di pianificazione derivato dagli eventi del workflow. */
export function planningStatusAfterProposal(kind: string): PlanningStatus {
  switch (kind) {
    case "PROPOSTA":
      return "IN_PROPOSTA";
    case "CONTROPROPOSTA":
      return "IN_CONTROPROPOSTA";
    case "CONFERMA_FINALE":
      return "CONFERMATA";
    default:
      return "IN_PROPOSTA";
  }
}

/** Stato commessa derivato dall'evento di pianificazione. */
export function projectStatusAfterProposal(
  current: ProjectStatus,
  kind: string,
): ProjectStatus {
  if (current === "ANNULLATA" || current === "ARCHIVIATA") return current;
  switch (kind) {
    case "PROPOSTA":
      return "PROPOSTA";
    case "CONTROPROPOSTA":
      return "CONTROPROPOSTA";
    case "CONFERMA_FINALE":
      return "CONFERMATA";
    default:
      return current;
  }
}

/** Etichetta della revisione, es. "Proposta 2" o "Controproposta 1". */
export function revisionLabel(kind: string, revisionNumber: number): string {
  switch (kind) {
    case "PROPOSTA":
      return `Proposta ${revisionNumber}`;
    case "CONTROPROPOSTA":
      return `Controproposta ${revisionNumber}`;
    case "CONFERMA_FINALE":
      return "Conferma finale";
    case "RICHIESTA_INFORMAZIONI":
      return `Richiesta informazioni ${revisionNumber}`;
    case "INDISPONIBILITA":
      return `Indisponibilita' dichiarata ${revisionNumber}`;
    default:
      return `Revisione ${revisionNumber}`;
  }
}
