/**
 * Customer Communication Engine — tipi deterministici.
 * Nessun invio email, nessuna dipendenza AI/Outlook/M365.
 */

export const CUSTOMER_MAIL_MILESTONES = [
  "PREPLANNING",
  "INSTALLATION_PLANNED",
  "CUSTOMER_PROBLEM",
  "COMPLETION",
] as const;

export type CustomerMailMilestone = (typeof CUSTOMER_MAIL_MILESTONES)[number];

export const CUSTOMER_MAIL_MILESTONE_LABELS: Record<
  CustomerMailMilestone,
  string
> = {
  PREPLANNING: "Preplanning",
  INSTALLATION_PLANNED: "Installation planned",
  CUSTOMER_PROBLEM: "Customer issue",
  COMPLETION: "Work completed",
};

export const CUSTOMER_MAIL_MILESTONE_USAGE: Record<
  CustomerMailMilestone,
  string
> = {
  PREPLANNING:
    "Used when the project is in preplanning. The date or period is indicative: it does not confirm the installation.",
  INSTALLATION_PLANNED:
    "Used when the installation is planned. The system adds the preparations and responsibilities already recorded on the project.",
  CUSTOMER_PROBLEM:
    "Used only when there is an open issue assigned to the customer (status Open or In progress).",
  COMPLETION:
    "Used when the project status is Completed. Completion is not inferred from the Operational Sheet, from a past date, or from the installation confirmation alone.",
};

export const CUSTOMER_MAIL_PLACEHOLDERS = [
  "PROJECT_ID",
  "CUSTOMER_NAME",
  "SITE_NAME",
  "SITE_ADDRESS",
  "PREPLANNED_DATE",
  "INSTALLATION_DATE",
  "CUSTOMER_CONTACT_NAME",
  "PLANNER_NAME",
  "COMPANY_LABEL",
  "OUR_WORKS",
  "CUSTOMER_WORKS",
  "PROBLEM_DESCRIPTION",
  "ROOT_CAUSE",
  "CUSTOMER_ACTION_REQUIRED",
  "PROJECT_TITLE",
  "POST_SALES_EMAIL",
] as const;

export type CustomerMailPlaceholder =
  (typeof CUSTOMER_MAIL_PLACEHOLDERS)[number];

export const REQUIRED_PLACEHOLDERS: Record<
  CustomerMailMilestone,
  readonly CustomerMailPlaceholder[]
> = {
  PREPLANNING: ["PROJECT_ID", "CUSTOMER_NAME", "PREPLANNED_DATE"],
  INSTALLATION_PLANNED: ["PROJECT_ID", "CUSTOMER_NAME", "INSTALLATION_DATE"],
  CUSTOMER_PROBLEM: [
    "PROJECT_ID",
    "CUSTOMER_NAME",
    "PROBLEM_DESCRIPTION",
    "ROOT_CAUSE",
  ],
  COMPLETION: ["PROJECT_ID", "CUSTOMER_NAME", "PROJECT_TITLE", "SITE_NAME"],
};

export type MasterTemplate = {
  milestone: CustomerMailMilestone;
  subject: string;
  intro: string;
  main: string;
  closing: string;
  /** Corpo composto (legacy BODY / compatibilità). */
  body: string;
};

export type MasterTemplateRegistry = Record<
  CustomerMailMilestone,
  MasterTemplate
>;

export type CustomerCausedIssue = {
  id: string;
  category: string;
  categoryLabel: string;
  description: string;
  requiredAction: string | null;
  occurredAt: Date | string | null;
  impactsPlanning: boolean;
  proposedNewDate: Date | string | null;
};

export type CustomerFacingBucket =
  | "COMPANY"
  | "CUSTOMER"
  | "UNRESOLVED"
  | "OMIT";

export type ResponsibilityCategory =
  | "ELECTRICAL_PREPARATION"
  | "CIVIL_PREPARATION"
  | "LIFTING"
  | "UNLOADING"
  | "DELIVERY"
  | "OTHER_WORKS";

export type ExtractedResponsibility = {
  category: ResponsibilityCategory;
  sourceCode: string;
  label: string;
  storedResponsibility: string | null;
  bucket: CustomerFacingBucket;
  detail?: string;
  completionStatus: "REQUIRED_UNKNOWN" | "OMITTED" | "UNKNOWN";
};

export type CatalogLabelMaps = {
  electrical?: Record<string, string>;
  civil?: Record<string, string>;
  liftTypes?: Record<string, string>;
};

export type CustomerMailSnapshot = {
  projectId: string;
  projectCode: string;
  customerName: string;
  siteName: string;
  siteAddress: string;
  contactEmail: string | null;
  customerContactName: string;
  plannerName: string;
  companyLabel: string;
  projectTitle: string;
  projectStatus: string;
  planningStatus: string;
  postSalesEmail: string | null;
  postSalesEmailInvalid?: boolean;
  /** Ignorato dalla scelta del modello: la completezza scheda non è il completamento. */
  schedaOperativaComplete: boolean;
  isPreplanning: boolean;
  plannedStart: Date | string | null;
  liftingResponsibility: string;
  liftingTypes: string[];
  liftingOtherText: string;
  unloadingCode: string;
  unloadingResponsibility: string;
  deliveryStatus: string;
  electricalPreparations: string[];
  electricalOtherText: string;
  civilPreparations: string[];
  civilOtherText: string;
  otherWorksNote: string;
  customerIssues: CustomerCausedIssue[];
  catalogLabels?: CatalogLabelMaps;
};

export type PlaceholderValues = Partial<Record<CustomerMailPlaceholder, string>>;

export type GeneratedCustomerMail = {
  milestone: CustomerMailMilestone;
  subject: string;
  body: string;
  recipientEmail: string | null;
  recipientAvailable: boolean;
  missing: string[];
  warnings: string[];
  values: PlaceholderValues;
};

export const CUSTOMER_MAIL_EVENTS = {
  GENERATED: "GENERATA",
  COPIED: "COPIATA",
  SENT: "INVIATA",
} as const;

export type CustomerMailEvent =
  (typeof CUSTOMER_MAIL_EVENTS)[keyof typeof CUSTOMER_MAIL_EVENTS];

export const CUSTOMER_MAIL_AUDIT_ACTIONS = {
  GENERATE: "CUSTOMER_MAIL_GENERATE",
  COPY: "CUSTOMER_MAIL_COPY",
  MARK_SENT: "CUSTOMER_MAIL_MARK_SENT",
  TEMPLATE_SAVE: "CUSTOMER_MAIL_TEMPLATE_SAVE",
  TEMPLATE_RESET: "CUSTOMER_MAIL_TEMPLATE_RESET",
} as const;

export const PLANNER_WARNING_HEADING =
  "CHECK BEFORE SENDING";

export const SYNTHETIC_PREVIEW_LABEL = "SAMPLE PREVIEW";

export const MASTER_EDITABLE_LABEL = "EDITABLE MASTER TEXT";

export const GENERATED_CONTENT_LABEL =
  "CONTENT GENERATED AUTOMATICALLY FROM THE PROJECT";
