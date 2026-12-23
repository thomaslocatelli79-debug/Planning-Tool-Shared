import { generateCustomerMailDraft } from "./generate";
import {
  extractCustomerResponsibilities,
  formatResponsibilitySections,
} from "./responsibilities";
import type {
  CustomerMailMilestone,
  CustomerMailSnapshot,
  GeneratedCustomerMail,
  MasterTemplate,
} from "./types";
import {
  GENERATED_CONTENT_LABEL,
  MASTER_EDITABLE_LABEL,
  SYNTHETIC_PREVIEW_LABEL,
} from "./types";

export function buildSyntheticCustomerMailSnapshot(): CustomerMailSnapshot {
  return {
    projectId: "preview-synthetic",
    projectCode: "ES-ANTEPRIMA-001",
    customerName: "Cliente Esempio S.p.A.",
    siteName: "Città Fittizia",
    siteAddress: "Via Esempio 1, 00000 Città Fittizia",
    contactEmail: "esempio.cliente@anteprima.test",
    customerContactName: "Mario Esempio",
    plannerName: "Planner Demo",
    companyLabel: "Azienda Esempio",
    projectTitle: "Impianto di esempio",
    projectStatus: "CONFERMATA",
    planningStatus: "CONFERMATA",
    postSalesEmail: "assistenza@example.com",
    schedaOperativaComplete: false,
    isPreplanning: false,
    plannedStart: "2026-12-15",
    liftingResponsibility: "AZIENDA",
    liftingTypes: ["PLE"],
    liftingOtherText: "",
    unloadingCode: "CLIENTE",
    unloadingResponsibility: "CLIENTE",
    deliveryStatus: "RITIRO_CLIENTE",
    electricalPreparations: ["LINEA_ALIMENTAZIONE_QUADRO"],
    electricalOtherText: "",
    civilPreparations: ["FOSSA_RAMPA"],
    civilOtherText: "",
    otherWorksNote: "",
    customerIssues: [
      {
        id: "preview-issue",
        category: "CLIENTE_NON_PRONTO",
        categoryLabel: "Cliente non pronto",
        description: "Area di posa di esempio non ancora liberata (dato sintetico).",
        requiredAction: "Liberare l'area di esempio",
        occurredAt: "2026-11-01",
        impactsPlanning: false,
        proposedNewDate: null,
      },
    ],
  };
}

export function buildSyntheticSnapshotForMilestone(
  milestone: CustomerMailMilestone,
): CustomerMailSnapshot {
  const base = buildSyntheticCustomerMailSnapshot();
  if (milestone === "PREPLANNING") {
    return { ...base, isPreplanning: true, plannedStart: "2026-12-15" };
  }
  if (milestone === "INSTALLATION_PLANNED") {
    return { ...base, isPreplanning: false, customerIssues: [] };
  }
  if (milestone === "COMPLETION") {
    return {
      ...base,
      isPreplanning: false,
      projectStatus: "COMPLETATA",
      planningStatus: "COMPLETATA",
      customerIssues: [],
      postSalesEmail: "assistenza@example.com",
    };
  }
  return { ...base, isPreplanning: false };
}

export type SyntheticMasterPreview = {
  label: typeof SYNTHETIC_PREVIEW_LABEL;
  masterEditableLabel: typeof MASTER_EDITABLE_LABEL;
  generatedContentLabel: typeof GENERATED_CONTENT_LABEL;
  milestone: CustomerMailMilestone;
  subject: string;
  intro: string;
  main: string;
  closing: string;
  generatedSections: string;
  draft: GeneratedCustomerMail;
};

export function generateSyntheticMasterPreview(args: {
  milestone: CustomerMailMilestone;
  template: MasterTemplate;
}): SyntheticMasterPreview {
  const snapshot = buildSyntheticSnapshotForMilestone(args.milestone);
  const draft = generateCustomerMailDraft({
    milestone: args.milestone,
    snapshot,
    templates: { [args.milestone]: args.template },
  });
  const extracted = extractCustomerResponsibilities(snapshot);
  const generatedSections = formatResponsibilitySections({
    milestone: args.milestone,
    extracted,
    companyLabel: snapshot.companyLabel,
  }).text;
  return {
    label: SYNTHETIC_PREVIEW_LABEL,
    masterEditableLabel: MASTER_EDITABLE_LABEL,
    generatedContentLabel: GENERATED_CONTENT_LABEL,
    milestone: args.milestone,
    subject: draft.subject,
    intro: args.template.intro,
    main: args.template.main,
    closing: args.template.closing,
    generatedSections,
    draft,
  };
}
