/**
 * Regola della Green Light.
 *
 * La Green Light e' concessa solo quando tutte le condizioni operative sono
 * soddisfatte. Operations Manager e Admin possono forzarla, ma la motivazione
 * e' obbligatoria e viene registrata nell'audit log.
 */
import type { LiftStatus, PlanningStatus, Responsibility, Role } from "./enums";
import { LIFT_TYPE_LABELS, RESPONSIBILITY_LABELS } from "./labels";
import type { ReadinessSummary } from "./readiness";

export type MissingAction = {
  code: string;
  label: string;
  responsibility: Responsibility;
  dueDate?: Date | null;
  ownerName?: string | null;
  hint?: string;
};

export type LiftInput = {
  id?: string;
  required: boolean;
  isBlocking: boolean;
  status: LiftStatus;
  type: string;
  responsibility: Responsibility;
};

export type GreenLightInput = {
  readiness: ReadinessSummary;
  planningStatus: PlanningStatus;
  hasTeam: boolean;
  durationDays: number | null | undefined;
  confirmedByCompany: boolean;
  confirmedBySupplier: boolean;
  lifts: LiftInput[];
};

export type GreenLightEvaluation = {
  canGrant: boolean;
  missing: MissingAction[];
};

/** Stati del mezzo considerati sufficienti per la pianificazione. */
export const LIFT_OK_STATUSES: readonly LiftStatus[] = [
  "CONFERMATO",
  "PRESENTE_IN_SITO",
];

export function isLiftSatisfied(lift: LiftInput): boolean {
  if (!lift.required) return true;
  if (!lift.isBlocking) return true;
  return LIFT_OK_STATUSES.includes(lift.status);
}

/** Mezzi obbligatori non confermati: bloccano la piena operativita'. */
export function unresolvedBlockingLifts(lifts: LiftInput[]): LiftInput[] {
  return lifts.filter((lift) => !isLiftSatisfied(lift));
}

/**
 * Valuta se la Green Light puo' essere concessa in modo ordinario e, in caso
 * negativo, elenca esattamente le azioni mancanti con il relativo responsabile.
 */
export function evaluateGreenLight(input: GreenLightInput): GreenLightEvaluation {
  const missing: MissingAction[] = [];

  if (!input.readiness.customerContacted) {
    missing.push({
      code: "CLIENTE_NON_CONTATTATO",
      label: "Contact the end customer and record the outcome",
      responsibility: "AZIENDA",
      hint: "Contact with the customer is always the company's responsibility.",
    });
  }

  if (!input.readiness.dateAgreed) {
    missing.push({
      code: "DATA_NON_CONCORDATA",
      label: "Agree the date with the customer",
      responsibility: "AZIENDA",
    });
  }

  for (const item of input.readiness.blockingOpen) {
    missing.push({
      code: `READINESS_${item.code}`,
      label: `Close the blocking item: ${item.label ?? item.code}`,
      responsibility: item.responsibility,
      dueDate: item.dueDate ?? null,
      ownerName: item.ownerName ?? null,
    });
  }

  if (!input.hasTeam) {
    missing.push({
      code: "SQUADRA_ASSENTE",
      label: "Assign a crew",
      responsibility: "INSTALLATORE",
    });
  }

  if (!input.durationDays || input.durationDays <= 0) {
    missing.push({
      code: "DURATA_ASSENTE",
      label: "Set the duration in days",
      responsibility: "INSTALLATORE",
    });
  }

  const planningConfirmed =
    input.planningStatus === "CONFERMATA" ||
    input.planningStatus === "IN_CORSO" ||
    input.planningStatus === "COMPLETATA";

  // v4.1: l'installatore non deve accettare/respingere la prepianificazione.
  // Manca solo la conferma ufficiale lato Azienda quando le date esistono.
  if (!input.confirmedByCompany && input.hasTeam) {
    missing.push({
      code: "CONFERMA_AZIENDA_MANCANTE",
      label: "Confirm the official planning (company)",
      responsibility: "AZIENDA",
    });
  }
  if (planningConfirmed === false && input.confirmedByCompany) {
    missing.push({
      code: "PIANIFICAZIONE_NON_CONFERMATA",
      label: "Close planning with the final confirmation",
      responsibility: "AZIENDA",
    });
  }

  for (const lift of unresolvedBlockingLifts(input.lifts)) {
    const typeLabel = LIFT_TYPE_LABELS[lift.type as keyof typeof LIFT_TYPE_LABELS] ?? lift.type;
    missing.push({
      code: "MEZZO_NON_CONFERMATO",
      label: `Confirm the lifting equipment: ${typeLabel}`,
      responsibility: lift.responsibility,
      hint: `Mezzo a carico di ${RESPONSIBILITY_LABELS[lift.responsibility]}.`,
    });
  }

  return { canGrant: missing.length === 0, missing };
}

/** Ruoli che possono concedere la Green Light in modo ordinario. */
const ROLES_CAN_GRANT: readonly Role[] = ["ADMIN", "OPERATIONS_MANAGER", "PLANNER"];

/** Ruoli che possono forzare la Green Light con motivazione obbligatoria. */
const ROLES_CAN_FORCE: readonly Role[] = ["ADMIN", "OPERATIONS_MANAGER"];

export function canGrantGreenLight(role: Role): boolean {
  return ROLES_CAN_GRANT.includes(role);
}

export function canForceGreenLight(role: Role): boolean {
  return ROLES_CAN_FORCE.includes(role);
}

export type GreenLightDecision =
  | { allowed: true; forced: boolean }
  | { allowed: false; reason: string };

/**
 * Decide se l'utente puo' concedere la Green Light nello stato attuale.
 * La forzatura richiede il ruolo adeguato e una motivazione non vuota.
 */
export function decideGreenLight(params: {
  role: Role;
  evaluation: GreenLightEvaluation;
  force: boolean;
  reason?: string | null;
}): GreenLightDecision {
  const { role, evaluation, force, reason } = params;

  if (!canGrantGreenLight(role)) {
    return {
      allowed: false,
      reason: "Your role cannot grant the Green Light.",
    };
  }

  if (evaluation.canGrant) {
    return { allowed: true, forced: false };
  }

  if (!force) {
    return {
      allowed: false,
      reason:
        "Some prerequisites are still missing: close them or request a reasoned override.",
    };
  }

  if (!canForceGreenLight(role)) {
    return {
      allowed: false,
      reason:
        "Only the Operations Manager and the Administrator can force the Green Light.",
    };
  }

  if (!reason || reason.trim().length < 10) {
    return {
      allowed: false,
      reason:
        "Forcing the Green Light requires a reason of at least 10 characters.",
    };
  }

  return { allowed: true, forced: true };
}
