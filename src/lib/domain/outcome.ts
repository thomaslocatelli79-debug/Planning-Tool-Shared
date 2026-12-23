/**
 * ESITO OPERATIVO: il riquadro dominante della scheda commessa.
 * Traduce lo stato complessivo in una sola frase inequivocabile.
 */
import type { OperationalOutcome, PlanningStatus, ProjectStatus, Tone } from "./enums";
import {
  OPERATIONAL_OUTCOME_MESSAGES,
  OPERATIONAL_OUTCOME_TONES,
  PROJECT_STATUS_LABELS,
} from "./labels";
import type { GreenLightEvaluation, LiftInput, MissingAction } from "./greenlight";
import { unresolvedBlockingLifts } from "./greenlight";
import type { ReadinessSummary } from "./readiness";

export type OutcomeInput = {
  status: ProjectStatus;
  planningStatus: PlanningStatus;
  greenLight: boolean;
  readiness: ReadinessSummary;
  lifts: LiftInput[];
  evaluation: GreenLightEvaluation;
  /** Problemi aperti che impattano la pianificazione. */
  blockingIssuesCount: number;
};

export type OutcomeResult = {
  outcome: OperationalOutcome;
  message: string;
  tone: Tone;
  /** Vero per commesse chiuse: la UI mostra un riquadro neutro. */
  isClosed: boolean;
  closedLabel: string | null;
  missing: MissingAction[];
};

const CLOSED_STATUSES: readonly ProjectStatus[] = [
  "COMPLETATA",
  "ANNULLATA",
  "ARCHIVIATA",
];

/**
 * Regole, in ordine di precedenza:
 * 1. commessa chiusa -> riquadro neutro con lo stato
 * 2. blocco readiness / mezzo obbligatorio / problema bloccante -> BLOCCATA
 * 3. Green Light concessa -> PRONTA
 * 4. pianificazione confermata senza Green Light -> CONFERMATA_SENZA_GREEN_LIGHT
 * 5. proposta in attesa dell'Installatore -> ATTESA_INSTALLATORE
 * 6. controproposta in attesa dell'Azienda -> ATTESA_AZIENDA
 * 7. altrimenti -> DA_VERIFICARE
 */
export function computeOperationalOutcome(input: OutcomeInput): OutcomeResult {
  const missing = input.evaluation.missing;

  if (CLOSED_STATUSES.includes(input.status)) {
    return {
      outcome: input.status === "COMPLETATA" ? "PRONTA" : "DA_VERIFICARE",
      message: `Project ${PROJECT_STATUS_LABELS[input.status].toLowerCase()}.`,
      tone: "grigio",
      isClosed: true,
      closedLabel: PROJECT_STATUS_LABELS[input.status],
      missing: [],
    };
  }

  const liftBlocked = unresolvedBlockingLifts(input.lifts).length > 0;
  const readinessBlocked = input.readiness.overall === "BLOCCATA";

  let outcome: OperationalOutcome;

  if (readinessBlocked || liftBlocked || input.blockingIssuesCount > 0) {
    outcome = "BLOCCATA";
  } else if (input.greenLight) {
    outcome = "PRONTA";
  } else if (
    input.planningStatus === "CONFERMATA" ||
    input.planningStatus === "IN_CORSO"
  ) {
    outcome = "CONFERMATA_SENZA_GREEN_LIGHT";
  } else if (input.planningStatus === "IN_CONTROPROPOSTA") {
    outcome = "ATTESA_AZIENDA";
  } else if (input.planningStatus === "IN_PROPOSTA") {
    // v4.1: prepianificazione visibile; non si attende accettazione installatore
    outcome = "DA_VERIFICARE";
  } else {
    outcome = "DA_VERIFICARE";
  }

  return {
    outcome,
    message: OPERATIONAL_OUTCOME_MESSAGES[outcome],
    tone: OPERATIONAL_OUTCOME_TONES[outcome],
    isClosed: false,
    closedLabel: null,
    missing,
  };
}
