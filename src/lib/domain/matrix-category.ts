/**
 * Categoria visiva della Planning Matrix (control tower) — v3 colori e label.
 * Non sostituisce gli stati di dominio: li mappa in semafori operativi.
 */
import type { Tone } from "./enums";

export const MATRIX_CATEGORIES = [
  "PREPLANNING",
  "ATTESA_INSTALLATORE",
  "PROPOSTA",
  "ATTESA_CLIENTE",
  "DA_VERIFICARE",
  "CONFERMATO",
  "GREEN_LIGHT",
  "A_RISCHIO",
  "RITORNO",
  "SNAG",
  "PROBLEMA",
  "NON_DISPONIBILE",
  "COMPLETATO",
] as const;
export type MatrixCategory = (typeof MATRIX_CATEGORIES)[number];

export const MATRIX_CATEGORY_LABELS: Record<MatrixCategory, string> = {
  PREPLANNING: "Preplanning",
  /** Legacy: non più in legenda; mappato a Preplanning in resolve. */
  ATTESA_INSTALLATORE: "Preplanning",
  PROPOSTA: "Change request",
  ATTESA_CLIENTE: "Waiting for customer",
  DA_VERIFICARE: "To verify",
  CONFERMATO: "Confirmed",
  GREEN_LIGHT: "Ready",
  A_RISCHIO: "At risk",
  RITORNO: "Return Visit",
  SNAG: "Snag",
  PROBLEMA: "At risk",
  NON_DISPONIBILE: "Non-project / unavailable",
  COMPLETATO: "Completed",
};

/** Categorie mostrate in legenda Planning (ordine UI). */
export const MATRIX_LEGEND_CATEGORIES: readonly MatrixCategory[] = [
  "PREPLANNING",
  "PROPOSTA",
  "ATTESA_CLIENTE",
  "DA_VERIFICARE",
  "CONFERMATO",
  "A_RISCHIO",
  "RITORNO",
  "SNAG",
  "NON_DISPONIBILE",
  "COMPLETATO",
] as const;

export const MATRIX_CATEGORY_TONES: Record<
  MatrixCategory,
  Tone | "arancione" | "azzurro" | "verde-scuro"
> = {
  PREPLANNING: "giallo",
  ATTESA_INSTALLATORE: "giallo",
  PROPOSTA: "blu",
  ATTESA_CLIENTE: "azzurro",
  DA_VERIFICARE: "arancione",
  CONFERMATO: "verde",
  GREEN_LIGHT: "verde-scuro",
  A_RISCHIO: "arancione",
  RITORNO: "rosso",
  SNAG: "rosso",
  PROBLEMA: "rosso",
  NON_DISPONIBILE: "grigio",
  COMPLETATO: "grigio",
};

export const MATRIX_CATEGORY_ICONS: Record<MatrixCategory, string> = {
  PREPLANNING: "calendar-clock",
  ATTESA_INSTALLATORE: "hourglass",
  PROPOSTA: "send",
  ATTESA_CLIENTE: "phone",
  DA_VERIFICARE: "search",
  CONFERMATO: "check",
  GREEN_LIGHT: "check-circle",
  A_RISCHIO: "alert-triangle",
  RITORNO: "rotate-ccw",
  SNAG: "wrench",
  PROBLEMA: "alert",
  NON_DISPONIBILE: "ban",
  COMPLETATO: "flag",
};

export type MatrixCategoryInput = {
  isPreplanning?: boolean;
  planningStatus?: string | null;
  projectStatus?: string | null;
  greenLight?: boolean;
  blockingCount?: number;
  openIssues?: number;
  priority?: string | null;
  returnType?: string | null;
  isUnavailable?: boolean;
  customerCommunicationStatus?: string | null;
  installerNotConfirmed?: boolean;
  hasPendingInstallerProposal?: boolean;
  simplifiedReadinessResult?: string | null;
  operationalConflict?: boolean;
  greenLightForced?: boolean;
  /** Problema aperto con impatto sulla pianificazione. */
  impactsPlanning?: boolean;
};

/**
 * Deriva la categoria operativa per un blocco della matrice.
 *
 * Precedenza deterministica (il primo match vince):
 * 1. NON_DISPONIBILE — blocco capacità non-commessa
 * 2. SNAG / RITORNO — visita collegata (tipo ReturnVisit)
 * 3. COMPLETATO — chiusura formale
 * 4. A_RISCHIO — problema critico / impatto planning (batte Green Light)
 * 5. PROPOSTA — richiesta modifica Installatore in attesa
 * 6. GREEN_LIGHT — prerequisiti esecuzione soddisfatti
 * 7. ATTESA_CLIENTE — conferma o riconferma cliente
 * 8. DA_VERIFICARE — confermato ma prerequisiti esecuzione incompleti
 * 9. CONFERMATO — date/squadra ufficiali
 * 10. PREPLANNING — capacità prenotata, non finale
 */
export function resolveMatrixCategory(input: MatrixCategoryInput): MatrixCategory {
  if (input.isUnavailable) return "NON_DISPONIBILE";
  if (input.operationalConflict) return "A_RISCHIO";

  const returnType = input.returnType?.toUpperCase();
  if (returnType === "SNAG") return "SNAG";
  if (
    returnType === "RITORNO" ||
    returnType === "RESIDUO" ||
    returnType === "CORRETTIVO" ||
    returnType === "COMPLETAMENTO_PARZIALE"
  ) {
    return "RITORNO";
  }

  const projectStatus = input.projectStatus ?? "";
  const planningStatus = input.planningStatus ?? "";
  const openIssues = input.openIssues ?? 0;
  const blockingCount = input.blockingCount ?? 0;

  if (projectStatus === "COMPLETATA" || planningStatus === "COMPLETATA") {
    return "COMPLETATO";
  }

  const criticalProblem =
    projectStatus === "SOSPESA" ||
    (openIssues > 0 && (blockingCount > 0 || Boolean(input.impactsPlanning)));
  if (criticalProblem) return "A_RISCHIO";

  if (input.hasPendingInstallerProposal) {
    return "PROPOSTA";
  }

  if (
    planningStatus === "IN_PROPOSTA" ||
    planningStatus === "IN_CONTROPROPOSTA" ||
    projectStatus === "PROPOSTA" ||
    projectStatus === "CONTROPROPOSTA"
  ) {
    return "PROPOSTA";
  }

  if (input.greenLight && !input.greenLightForced) {
    return "CONFERMATO";
  }

  const customerWait =
    input.customerCommunicationStatus === "IN_ATTESA_CONFERMA" ||
    input.customerCommunicationStatus === "DA_RICONFERMARE";
  if (customerWait) return "ATTESA_CLIENTE";

  const readinessIncomplete =
    input.simplifiedReadinessResult === "BLOCKED" ||
    input.simplifiedReadinessResult === "TO_VERIFY" ||
    ((input.blockingCount ?? 0) > 0 && !input.greenLight);

  const officiallyPlanned =
    planningStatus === "CONFERMATA" ||
    projectStatus === "CONFERMATA" ||
    projectStatus === "GREEN_LIGHT" ||
    projectStatus === "IN_CORSO" ||
    projectStatus === "PRECONFERMATA";

  if (officiallyPlanned && readinessIncomplete) {
    return "DA_VERIFICARE";
  }

  if (openIssues > 0) return "A_RISCHIO";

  if (officiallyPlanned) {
    return "CONFERMATO";
  }

  if (input.isPreplanning || planningStatus === "PREPIANIFICATA") {
    return "PREPLANNING";
  }

  return "PREPLANNING";
}

/** Stati preplanning espliciti (mappati sugli stati Project/Planning esistenti). */
export const PREPLANNING_STATUSES = [
  "BOZZA_PREPLANNING",
  "PREPLANNED",
  "DA_CONFERMARE",
  "PROPOSTA_INVIATA",
  "CONTROPROPOSTA",
  "CONFERMATO",
  "GREEN_LIGHT",
  "A_RISCHIO",
  "RITORNO",
  "SNAG",
  "COMPLETATO",
  "ANNULLATO",
] as const;
export type PreplanningStatus = (typeof PREPLANNING_STATUSES)[number];

export function mapPreplanningToProjectStatus(
  status: PreplanningStatus,
): { status: string; planningStatus: string; isPreplanning: boolean } {
  switch (status) {
    case "BOZZA_PREPLANNING":
      return { status: "BOZZA", planningStatus: "PREPIANIFICATA", isPreplanning: true };
    case "PREPLANNED":
      return {
        status: "DA_COMPLETARE",
        planningStatus: "PREPIANIFICATA",
        isPreplanning: true,
      };
    case "DA_CONFERMARE":
      return {
        status: "PRECONFERMATA",
        planningStatus: "PREPIANIFICATA",
        isPreplanning: true,
      };
    case "PROPOSTA_INVIATA":
      return { status: "PROPOSTA", planningStatus: "IN_PROPOSTA", isPreplanning: false };
    case "CONTROPROPOSTA":
      return {
        status: "CONTROPROPOSTA",
        planningStatus: "IN_CONTROPROPOSTA",
        isPreplanning: false,
      };
    case "CONFERMATO":
      return { status: "CONFERMATA", planningStatus: "CONFERMATA", isPreplanning: false };
    case "GREEN_LIGHT":
      return { status: "GREEN_LIGHT", planningStatus: "CONFERMATA", isPreplanning: false };
    case "A_RISCHIO":
      return { status: "SOSPESA", planningStatus: "CONFERMATA", isPreplanning: false };
    case "RITORNO":
    case "SNAG":
      return { status: "IN_CORSO", planningStatus: "IN_CORSO", isPreplanning: false };
    case "COMPLETATO":
      return { status: "COMPLETATA", planningStatus: "COMPLETATA", isPreplanning: false };
    case "ANNULLATO":
      return { status: "ANNULLATA", planningStatus: "ANNULLATA", isPreplanning: false };
    default:
      return {
        status: "DA_COMPLETARE",
        planningStatus: "PREPIANIFICATA",
        isPreplanning: true,
      };
  }
}
