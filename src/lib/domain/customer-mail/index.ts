/**
 * Customer Communication Engine — registry deterministico, template-driven.
 * Non invia email. Non usa AI, Outlook, Graph, SMTP, OAuth.
 */

export {
  CUSTOMER_MAIL_AUDIT_ACTIONS,
  CUSTOMER_MAIL_EVENTS,
  CUSTOMER_MAIL_MILESTONES,
  CUSTOMER_MAIL_MILESTONE_LABELS,
  CUSTOMER_MAIL_MILESTONE_USAGE,
  CUSTOMER_MAIL_PLACEHOLDERS,
  GENERATED_CONTENT_LABEL,
  MASTER_EDITABLE_LABEL,
  PLANNER_WARNING_HEADING,
  REQUIRED_PLACEHOLDERS,
  SYNTHETIC_PREVIEW_LABEL,
  type CatalogLabelMaps,
  type CustomerCausedIssue,
  type CustomerFacingBucket,
  type CustomerMailEvent,
  type CustomerMailMilestone,
  type CustomerMailSnapshot,
  type ExtractedResponsibility,
  type GeneratedCustomerMail,
  type MasterTemplate,
  type MasterTemplateRegistry,
  type PlaceholderValues,
  type ResponsibilityCategory,
} from "./types";

export {
  cloneDefaultTemplate,
  composeMasterBody,
  DEFAULT_CUSTOMER_MAIL_TEMPLATES,
  DEFAULT_FALLBACK_PHRASES,
} from "./defaults";

export {
  assertNoUnresolvedTokens,
  extractPlaceholders,
  isAllowedPlaceholder,
  renderTemplate,
  validateTemplatePlaceholders,
} from "./placeholders";

export {
  allMilestones,
  eligibleMilestones,
  hasCustomerCausedOpenIssue,
  isMilestoneEligible,
  NO_ELIGIBLE_CUSTOMER_MAIL_MESSAGE,
  suggestMilestone,
} from "./eligibility";

export {
  buildPlaceholderValues,
  formatWorksBlock,
  mapSchedaResponsibilities,
} from "./mapping";

export {
  ADDITIONAL_CUSTOMER_HEADING,
  companyActivitiesHeading,
  customerBodyHasForbiddenClaims,
  customerBodyLeaksTechnicalToken,
  defaultCatalogLabelMaps,
  extractCustomerResponsibilities,
  formatResponsibilitySections,
  humanResponsibilityLine,
  mapStoredResponsibilityToBucket,
  PREDISPOSIZIONI_HEADING,
  PREDISPOSIZIONI_INTRO_INSTALLATION,
  PREDISPOSIZIONI_INTRO_PREPLANNING,
  type ExtractedResponsibilities,
} from "./responsibilities";

export {
  copiedIsNotSent,
  eventIsSent,
  generateCustomerMailDraft,
  generatedIsNotSent,
  milestoneLabel,
  prepareCustomerMailSelection,
  repairPreplanningBodyWithoutDate,
} from "./generate";

export {
  buildSyntheticCustomerMailSnapshot,
  buildSyntheticSnapshotForMilestone,
  generateSyntheticMasterPreview,
} from "./preview";

export { formatCopyAll, formatCopyBody, formatCopySubject } from "./copy";

export {
  applyCompletionAttachmentSentence,
  COMPLETION_ATTACHMENT_SENTENCE,
  INVALID_POST_SALES_EMAIL_WARNING,
  MISSING_POST_SALES_EMAIL_WARNING,
  parsePostSalesEmail,
  POST_SALES_EMAIL_SETTING_KEY,
  validatePostSalesEmailInput,
} from "./completion";

export {
  cloneRegistry,
  isUsableMasterTemplate,
  normalizeMasterTemplate,
  resolveMasterTemplates,
  resolveMilestoneTemplate,
} from "./resolve-template";

export {
  isCopiedStatus,
  isGeneratedStatus,
  statusLabel,
  statusOnCopy,
  statusOnGenerate,
  statusOnMarkSent,
} from "./status";
