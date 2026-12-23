/**
 * Dominio ripianificazione ufficiale (CAMBIA PLANNING).
 * Separato dalle richieste Installatore (proposta-only).
 */
import type { IssueCategory } from "@/lib/domain/enums";

export const REPLANNING_CAUSES = [
  {
    code: "AFFINAMENTO_PREPLANNING",
    label: "Preplanning refinement / date to be redefined",
    issueCategory: "ALTRO" as IssueCategory,
    createsIssue: false,
  },
  {
    code: "AGGIUNTA_RISORSA",
    label: "Add crew / installer",
    issueCategory: "ALTRO" as IssueCategory,
    createsIssue: false,
  },
  {
    code: "UNIONE_STESSO_GIORNO",
    label: "Combine activities on the same day",
    issueCategory: "ALTRO" as IssueCategory,
    createsIssue: false,
  },
  {
    code: "CLIENTE_RICHIEDE_MODIFICA",
    label: "Customer requests a change",
    issueCategory: "RICHIESTA_AGGIUNTIVA_CLIENTE" as IssueCategory,
  },
  {
    code: "SITO_NON_PRONTO",
    label: "Site not ready",
    issueCategory: "CLIENTE_NON_PRONTO" as IssueCategory,
  },
  {
    code: "PREDISPOSIZIONI_ERRATE",
    label: "Preparation works incorrect",
    issueCategory: "OPERE_CIVILI_INCOMPLETE" as IssueCategory,
  },
  {
    code: "MANCA_MATERIALE",
    label: "Material missing",
    issueCategory: "MATERIALE_MANCANTE" as IssueCategory,
  },
  {
    code: "MATERIALE_NON_ARRIVATO",
    label: "Material not arrived",
    issueCategory: "MATERIALE_MANCANTE" as IssueCategory,
  },
  {
    code: "ERRORE_PRODUZIONE",
    label: "Production error",
    issueCategory: "PROBLEMA_TECNICO" as IssueCategory,
  },
  {
    code: "ERRORE_MISURE",
    label: "Measurement / product configuration error",
    issueCategory: "PROBLEMA_TECNICO" as IssueCategory,
  },
  {
    code: "MEZZI_NON_PRESENTI",
    label: "Lifting equipment not on site",
    issueCategory: "MEZZO_ASSENTE" as IssueCategory,
  },
  {
    code: "MEZZI_SBAGLIATI",
    label: "Wrong or faulty lifting equipment",
    issueCategory: "MEZZO_NON_IDONEO" as IssueCategory,
  },
  {
    code: "INDISPONIBILITA_SQUADRA",
    label: "Crew unavailable",
    issueCategory: "PERSONALE_INDISPONIBILE" as IssueCategory,
  },
  {
    code: "RITARDO_PRODUZIONE",
    label: "Production delay",
    issueCategory: "RITARDO_ATTIVITA_PRECEDENTE" as IssueCategory,
  },
  {
    code: "PROBLEMA_LOGISTICO",
    label: "Logistics issue",
    issueCategory: "TRASPORTO" as IssueCategory,
  },
  {
    code: "METEO",
    label: "Weather / external event",
    issueCategory: "METEO" as IssueCategory,
  },
  {
    code: "ALTRO",
    label: "Other",
    issueCategory: "ALTRO" as IssueCategory,
    requiresText: true,
  },
] as const;

export type ReplanningCauseCode = (typeof REPLANNING_CAUSES)[number]["code"];

export function getReplanningCause(code: string) {
  return REPLANNING_CAUSES.find((c) => c.code === code) ?? null;
}

export function causeCreatesIssue(code: string): boolean {
  const cause = getReplanningCause(code);
  if (!cause) return true;
  return !("createsIssue" in cause && cause.createsIssue === false);
}

/** Cliente aveva accettato le date precedenti: richiede riconferma. */
export const CUSTOMER_STATUS_AFTER_REPLAN = "DA_RICONFERMARE" as const;

export function isMaterialPlanningChange(params: {
  oldStart: Date;
  oldEnd: Date;
  oldTeamId: string;
  oldDuration: number;
  newStart: Date;
  newEnd: Date;
  newTeamId: string;
  newDuration: number;
}): boolean {
  return (
    params.oldStart.getTime() !== params.newStart.getTime() ||
    params.oldEnd.getTime() !== params.newEnd.getTime() ||
    params.oldTeamId !== params.newTeamId ||
    params.oldDuration !== params.newDuration
  );
}

export function canUseCambiaPlanning(params: {
  role: string;
  permissionModifica: boolean;
  plannerId: string | null;
  userId: string;
}): boolean {
  if (!params.permissionModifica) return false;
  if (
    params.role === "ADMIN" ||
    params.role === "OPERATIONS_MANAGER" ||
    params.role === "PLANNER"
  ) {
    return true;
  }
  return false;
}
