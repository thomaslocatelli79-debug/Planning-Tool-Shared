/**
 * Check commessa / Green Light coerente con Scheda operativa v4.1.
 * Non usa più le 14 voci bloccanti della readiness classica.
 */
import type { Responsibility } from "./enums";
import type { MissingAction, GreenLightEvaluation } from "./greenlight";
import {
  isSchedaOperativaComplete,
  listSchedaOperativaGaps,
  schedaInputFromProject,
  type SchedaOperativaInput,
} from "./scheda-operativa";

export type OperationalCheckInput = {
  scheda: SchedaOperativaInput;
  customerContacted: boolean;
  customerAccepted: boolean;
  hasOfficialDates: boolean;
  hasTeam: boolean;
  durationDays: number | null | undefined;
  confirmedByCompany: boolean;
  planningStatus: string;
  openBlockingIssues: number;
  greenLightAlready: boolean;
};

export function evaluateOperationalCheck(
  input: OperationalCheckInput,
): GreenLightEvaluation {
  const missing: MissingAction[] = [];

  for (const gap of listSchedaOperativaGaps(input.scheda)) {
    missing.push({
      code: `SCHEDA_${gap.code}`,
      label: `Scheda operativa: ${gap.label}`,
      responsibility: "AZIENDA" as Responsibility,
    });
  }

  if (!input.customerAccepted) {
    missing.push({
      code: "CLIENTE",
      label: input.customerContacted
        ? "Customer not confirmed yet"
        : "Contact the customer and obtain confirmation",
      responsibility: "AZIENDA",
    });
  }

  if (!input.hasOfficialDates) {
    missing.push({
      code: "DATES",
      label: "Official dates missing (preplan from Planning)",
      responsibility: "AZIENDA",
    });
  }

  if (!input.hasTeam) {
    missing.push({
      code: "SQUADRA_ASSENTE",
      label: "Assign a crew",
      responsibility: "AZIENDA",
    });
  }

  if (!input.durationDays || input.durationDays <= 0) {
    missing.push({
      code: "DURATA_ASSENTE",
      label: "Set the duration in days",
      responsibility: "AZIENDA",
    });
  }

  if (input.hasTeam && !input.confirmedByCompany) {
    missing.push({
      code: "CONFERMA_AZIENDA_MANCANTE",
      label: "Confirm the official planning (company)",
      responsibility: "AZIENDA",
    });
  }

  const planningConfirmed =
    input.planningStatus === "CONFERMATA" ||
    input.planningStatus === "IN_CORSO" ||
    input.planningStatus === "COMPLETATA";

  if (input.confirmedByCompany && !planningConfirmed) {
    missing.push({
      code: "PIANIFICAZIONE_NON_CONFERMATA",
      label: "Close planning with the final confirmation",
      responsibility: "AZIENDA",
    });
  }

  if (input.openBlockingIssues > 0) {
    missing.push({
      code: "ISSUES",
      label: `${input.openBlockingIssues} critical issues open`,
      responsibility: "AZIENDA",
    });
  }

  return { canGrant: missing.length === 0, missing };
}

export function buildOperationalCheckFromProject(project: {
  hsSiteAccessStatus?: string | null;
  hsDocsStatus?: string | null;
  electricalPreparationsJson?: unknown;
  electricalOtherText?: string | null;
  civilPreparationsJson?: unknown;
  civilOtherText?: string | null;
  otherWorksNote?: string | null;
  deliveryStatus?: string | null;
  unloadingStatus?: string | null;
  liftingResponsibility?: string | null;
  liftingEquipmentTypesJson?: unknown;
  liftingOtherText?: string | null;
  liftingEquipmentOnSiteStatus?: string | null;
  customerContacted?: boolean;
  customerCommunicationStatus?: string | null;
  plannedStart?: Date | null;
  assignedTeamId?: string | null;
  durationDays?: number | null;
  planningStatus?: string | null;
  greenLight?: boolean;
  assignments?: Array<{
    status: string;
    confirmedByCompany: boolean;
  }>;
  issues?: Array<{
    status: string;
    impactsPlanning: boolean;
    severity: string;
  }>;
}): {
  evaluation: GreenLightEvaluation;
  schedaComplete: boolean;
  scheda: SchedaOperativaInput;
} {
  const scheda = schedaInputFromProject(project);
  const active = project.assignments?.find((a) => a.status === "ATTIVA");
  const openBlockingIssues =
    project.issues?.filter(
      (i) =>
        (i.status === "APERTO" || i.status === "IN_GESTIONE") &&
        i.impactsPlanning &&
        i.severity === "CRITICA",
    ).length ?? 0;

  const customerAccepted =
    project.customerCommunicationStatus === "ACCETTATO" ||
    project.customerCommunicationStatus === "CLIENTE_HA_ACCETTATO";

  const evaluation = evaluateOperationalCheck({
    scheda,
    customerContacted: Boolean(project.customerContacted) || customerAccepted,
    customerAccepted,
    hasOfficialDates: Boolean(project.plannedStart),
    hasTeam: Boolean(project.assignedTeamId),
    durationDays: project.durationDays,
    confirmedByCompany: active?.confirmedByCompany ?? false,
    planningStatus: project.planningStatus ?? "NON_PIANIFICATA",
    openBlockingIssues,
    greenLightAlready: Boolean(project.greenLight),
  });

  return {
    evaluation,
    schedaComplete: isSchedaOperativaComplete(scheda),
    scheda,
  };
}
