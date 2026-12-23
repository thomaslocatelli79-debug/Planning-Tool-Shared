/**
 * Etichette operative v3 — nascondono gli stati tecnici backend.
 */
import type { MatrixCategory } from "./matrix-category";

export const OPERATIONAL_LABELS = [
  "Preplanning",
  "Change request",
  "Waiting for customer",
  "To verify",
  "Confirmed",
  "At risk",
  "Return Visit",
  "Snag",
  "Completed",
] as const;
export type OperationalLabel = (typeof OPERATIONAL_LABELS)[number];

export type OperationalContext = {
  category: MatrixCategory;
  customerCommunicationStatus?: string | null;
  installerNotConfirmed?: boolean;
  hasPendingInstallerProposal?: boolean;
  simplifiedReadinessResult?: string | null;
  returnType?: string | null;
};

/**
 * Label corta per UI ordinaria (non espone enum tecnici).
 */
export function resolveOperationalLabel(
  ctx: OperationalContext,
): OperationalLabel {
  if (ctx.returnType === "SNAG" || ctx.category === "SNAG") {
    return "Snag";
  }
  if (ctx.category === "RITORNO" || ctx.returnType) {
    return "Return Visit";
  }
  if (ctx.category === "COMPLETATO") return "Completed";
  if (ctx.category === "GREEN_LIGHT") return "Confirmed";
  if (ctx.category === "PROBLEMA" || ctx.category === "A_RISCHIO") {
    return "At risk";
  }
  if (ctx.hasPendingInstallerProposal || ctx.category === "PROPOSTA") {
    return "Change request";
  }
  if (
    ctx.customerCommunicationStatus === "IN_ATTESA_CONFERMA" ||
    ctx.customerCommunicationStatus === "DA_RICONFERMARE"
  ) {
    return "Waiting for customer";
  }
  if (
    ctx.simplifiedReadinessResult === "TO_VERIFY" ||
    ctx.simplifiedReadinessResult === "BLOCKED"
  ) {
    if (ctx.category === "CONFERMATO" || ctx.category === "DA_VERIFICARE") {
      return "To verify";
    }
  }
  if (ctx.category === "CONFERMATO") return "Confirmed";
  // v4.2: non esiste più "attesa conferma installatore"
  if (ctx.category === "ATTESA_INSTALLATORE") return "Preplanning";
  if (ctx.category === "PREPLANNING") return "Preplanning";
  if (ctx.category === "NON_DISPONIBILE") return "Completed";
  return "Preplanning";
}

/** Verde/confermata: planner + cliente + scheda operativa. Nessuna conferma installatore. */
export function canBecomeGreen(params: {
  plannerConfirmed: boolean;
  customerAccepted: boolean;
  readinessReady: boolean;
  /** @deprecated ignorato — l'installatore non conferma più */
  installerAccepted?: boolean;
}): boolean {
  return (
    params.plannerConfirmed &&
    params.customerAccepted &&
    params.readinessReady
  );
}

/**
 * Esito stato dopo applyPlan: conferma Azienda sola finalizza
 * (confirmedBySupplier non e' piu' un gate).
 */
export function resolveCompanyApplyPlanOutcome(params: {
  confirmedByCompany: boolean;
  currentStatus: string;
  greenLight: boolean;
  isPreplanning?: boolean;
  currentPlanningStatus?: string;
  preserveLifecycle?: boolean;
}): {
  planningStatus:
    | "IN_CORSO"
    | "CONFERMATA"
    | "IN_CONTROPROPOSTA"
    | "PREPIANIFICATA";
  status: string;
  setConfirmedAt: boolean;
} {
  const keepStatus =
    params.currentStatus === "IN_CORSO" ||
    params.currentStatus === "COMPLETATA" ||
    params.currentStatus === "SOSPESA";

  if (params.preserveLifecycle) {
    const keepPreplanning =
      params.isPreplanning ||
      params.currentPlanningStatus === "PREPIANIFICATA" ||
      params.currentStatus === "BOZZA" ||
      params.currentStatus === "DA_COMPLETARE" ||
      params.currentStatus === "PRONTA_PER_PROPOSTA";
    if (keepPreplanning) {
      return {
        planningStatus: "PREPIANIFICATA",
        status: params.currentStatus,
        setConfirmedAt: false,
      };
    }
  }

  if (!params.confirmedByCompany) {
    return {
      planningStatus: "IN_CONTROPROPOSTA",
      status: keepStatus ? params.currentStatus : "PRECONFERMATA",
      setConfirmedAt: false,
    };
  }

  return {
    planningStatus:
      params.currentStatus === "IN_CORSO" ? "IN_CORSO" : "CONFERMATA",
    status: keepStatus
      ? params.currentStatus
      : params.greenLight
        ? "GREEN_LIGHT"
        : "CONFERMATA",
    setConfirmedAt: true,
  };
}

/** Cliente ok per convertire prepianificazione → pianificazione. */
export function isCustomerOkForConvert(params: {
  customerCommunicationStatus?: string | null;
  customerContacted?: boolean;
  confirmCustomerFlag?: string | null;
}): boolean {
  return (
    params.customerCommunicationStatus === "ACCETTATO" ||
    Boolean(params.customerContacted) ||
    params.confirmCustomerFlag === "1"
  );
}
