import {
  applyCompletionAttachmentSentence,
  INVALID_POST_SALES_EMAIL_WARNING,
  milestoneStateWarnings,
  MISSING_POST_SALES_EMAIL_WARNING,
} from "./completion";
import { DEFAULT_CUSTOMER_MAIL_TEMPLATES, DEFAULT_FALLBACK_PHRASES } from "./defaults";
import { eligibleMilestones, suggestMilestone } from "./eligibility";
import { buildPlaceholderValues } from "./mapping";
import {
  assertNoUnresolvedTokens,
  collapseBlankLines,
  renderTemplate,
} from "./placeholders";
import {
  extractCustomerResponsibilities,
  formatResponsibilitySections,
} from "./responsibilities";
import { normalizeMasterTemplate, resolveMilestoneTemplate } from "./resolve-template";
import {
  CUSTOMER_MAIL_EVENTS,
  CUSTOMER_MAIL_MILESTONE_LABELS,
  REQUIRED_PLACEHOLDERS,
  type CustomerMailEvent,
  type CustomerMailMilestone,
  type CustomerMailSnapshot,
  type GeneratedCustomerMail,
  type MasterTemplate,
  type MasterTemplateRegistry,
} from "./types";

export function repairPreplanningBodyWithoutDate(body: string): string {
  let next = body.replace(
    /Sulla base delle attuali conferme di produzione, prevediamo di poter effettuare l'installazione a partire dal\s*\.?\s*/gi,
    `${DEFAULT_FALLBACK_PHRASES.PREPLANNING_WITHOUT_DATE}\n\n`,
  );
  next = next.replace(
    /In vista della futura installazione, sulla base delle attuali conferme di produzione, la data indicativa \/ il periodo previsto è\s*\.?\s*/gi,
    `${DEFAULT_FALLBACK_PHRASES.PREPLANNING_WITHOUT_DATE}\n\n`,
  );
  next = next.replace(
    /In questa fase di prepianificazione la previsione di intervento è:\s*\.?\s*/gi,
    `${DEFAULT_FALLBACK_PHRASES.PREPLANNING_WITHOUT_DATE}\n\n`,
  );
  next = next.replace(
    /La data indicata rappresenta al momento una previsione di pianificazione e verrà successivamente confermata dal nostro ufficio\.\s*/gi,
    "",
  );
  next = next.replace(
    /La data indicata è una previsione operativa derivata dalle conferme di produzione\/prepianificazione; non costituisce ancora conferma definitiva di installazione\.\s*/gi,
    "",
  );
  return collapseBlankLines(next);
}

function usesLegacyWorksPlaceholders(template: MasterTemplate): boolean {
  const blob = [
    template.subject,
    template.intro,
    template.main,
    template.closing,
    template.body,
  ].join("\n");
  return /\{\{\s*(OUR_WORKS|CUSTOMER_WORKS)\s*\}\}/.test(blob);
}

function assembleBody(args: {
  milestone: CustomerMailMilestone;
  template: MasterTemplate;
  values: ReturnType<typeof buildPlaceholderValues>;
  snapshot: CustomerMailSnapshot;
}): { body: string; unresolved: string[] } {
  const normalized = normalizeMasterTemplate(args.milestone, args.template);
  const extracted = extractCustomerResponsibilities(args.snapshot);
  const generated = formatResponsibilitySections({
    milestone: args.milestone,
    extracted,
    companyLabel: args.snapshot.companyLabel,
  }).text;

  const introRendered = renderTemplate(normalized.intro, args.values);
  const mainRendered = renderTemplate(normalized.main, args.values);
  const closingRendered = renderTemplate(normalized.closing, args.values);
  const unresolved = [
    ...introRendered.unresolved,
    ...mainRendered.unresolved,
    ...closingRendered.unresolved,
  ];

  if (usesLegacyWorksPlaceholders(normalized)) {
    const bodyRendered = renderTemplate(normalized.body, args.values);
    return {
      body: collapseBlankLines(bodyRendered.text),
      unresolved: [...unresolved, ...bodyRendered.unresolved],
    };
  }

  const body = collapseBlankLines(
    [
      introRendered.text,
      generated,
      mainRendered.text,
      closingRendered.text,
    ]
      .map((part) => part.trim())
      .filter(Boolean)
      .join("\n\n"),
  );
  return { body, unresolved: [...new Set(unresolved)] };
}

export function generateCustomerMailDraft(args: {
  milestone: CustomerMailMilestone;
  snapshot: CustomerMailSnapshot;
  templates?: Partial<MasterTemplateRegistry>;
  preferProblem?: boolean;
  includeAttachmentSentence?: boolean;
}): GeneratedCustomerMail {
  void args.preferProblem;
  const milestone = args.milestone;
  const stored = args.templates?.[milestone];
  const resolved = resolveMilestoneTemplate(milestone, stored);
  const master = resolved.template;
  const values = buildPlaceholderValues(milestone, args.snapshot);
  const missing: string[] = [];
  const warnings: string[] = [];
  if (resolved.reason) warnings.push(resolved.reason);

  const extracted = extractCustomerResponsibilities(args.snapshot);
  warnings.push(...extracted.warnings);

  for (const key of REQUIRED_PLACEHOLDERS[milestone]) {
    if (!values[key]?.trim()) missing.push(key);
  }

  if (milestone === "PREPLANNING" && !args.snapshot.plannedStart) {
    warnings.push(
      "Preplanning date is not available. No date was invented.",
    );
  }
  if (milestone === "PREPLANNING" && !args.snapshot.isPreplanning) {
    warnings.push(
      "The project is no longer in preplanning. The text uses the official date only if it is already present; this is not a new forecast.",
    );
  }
  if (milestone === "INSTALLATION_PLANNED" && args.snapshot.isPreplanning) {
    warnings.push(
      "Installation is not yet confirmed. The preplanning date is not used as the final installation date.",
    );
  }
  if (milestone === "INSTALLATION_PLANNED" && !args.snapshot.plannedStart) {
    warnings.push(
      "Installation date is not available. No date was invented.",
    );
  }
  if (
    milestone === "CUSTOMER_PROBLEM" &&
    args.snapshot.customerIssues.length === 0
  ) {
    warnings.push(
      "No open issue is classified as the customer's responsibility.",
    );
  }
  if (args.snapshot.customerIssues.length > 1) {
    warnings.push(
      `There are ${args.snapshot.customerIssues.length} open issues assigned to the customer. The draft uses the most recent one.`,
    );
  }
  warnings.push(...milestoneStateWarnings(args.snapshot, milestone));
  if (milestone === "COMPLETION" && !args.snapshot.postSalesEmail?.trim()) {
    warnings.push(
      args.snapshot.postSalesEmailInvalid
        ? INVALID_POST_SALES_EMAIL_WARNING
        : MISSING_POST_SALES_EMAIL_WARNING,
    );
  }

  const recipient = args.snapshot.contactEmail?.trim() || null;
  if (!recipient) {
    warnings.push("Recipient email is not available");
  }

  let subjectRendered = renderTemplate(master.subject, values);
  let assembled = assembleBody({
    milestone,
    template: master,
    values,
    snapshot: args.snapshot,
  });

  if (!subjectRendered.text.trim() || !assembled.body.trim()) {
    const fallback = DEFAULT_CUSTOMER_MAIL_TEMPLATES[milestone];
    subjectRendered = renderTemplate(fallback.subject, values);
    assembled = assembleBody({
      milestone,
      template: fallback,
      values,
      snapshot: args.snapshot,
    });
    warnings.push(
      "Custom template is empty or not valid: the default Master Template was used.",
    );
  }

  for (const name of [...subjectRendered.unresolved, ...assembled.unresolved]) {
    if (REQUIRED_PLACEHOLDERS[milestone].includes(name as never)) {
      warnings.push(`Missing data: ${name}`);
    }
  }

  let subject = collapseBlankLines(subjectRendered.text);
  let body = collapseBlankLines(assembled.body);
  if (milestone === "PREPLANNING" && !values.PREPLANNED_DATE) {
    body = repairPreplanningBodyWithoutDate(body);
  }

  if (!assertNoUnresolvedTokens(subject) || !assertNoUnresolvedTokens(body)) {
    warnings.push("Unresolved placeholders were omitted.");
  }

  if (!subject.trim()) {
    subject = collapseBlankLines(
      `Programmazione installazione – ${args.snapshot.projectCode} – ${args.snapshot.customerName}`,
    );
  }
  if (!body.trim()) {
    assembled = assembleBody({
      milestone,
      template: DEFAULT_CUSTOMER_MAIL_TEMPLATES[milestone],
      values,
      snapshot: args.snapshot,
    });
    body = assembled.body;
    if (milestone === "PREPLANNING" && !values.PREPLANNED_DATE) {
      body = repairPreplanningBodyWithoutDate(body);
    }
  }
  if (milestone === "COMPLETION") {
    body = applyCompletionAttachmentSentence(
      body,
      Boolean(args.includeAttachmentSentence),
    );
  }

  return {
    milestone,
    subject,
    body,
    recipientEmail: recipient,
    recipientAvailable: Boolean(recipient),
    missing: [...new Set(missing)],
    warnings: [...new Set(warnings)],
    values,
  };
}

export function prepareCustomerMailSelection(args: {
  snapshot: CustomerMailSnapshot;
  requested?: CustomerMailMilestone | null;
  preferProblem?: boolean;
}): {
  eligible: CustomerMailMilestone[];
  suggested: CustomerMailMilestone | null;
  selected: CustomerMailMilestone | null;
} {
  const eligible = eligibleMilestones(args.snapshot);
  const suggested = suggestMilestone(args.snapshot, args.preferProblem);
  const requested = args.requested ?? null;
  return {
    eligible,
    suggested,
    selected: requested ?? suggested,
  };
}

export function eventIsSent(event: CustomerMailEvent): boolean {
  return event === CUSTOMER_MAIL_EVENTS.SENT;
}

export function generatedIsNotSent(): boolean {
  const generated: string = CUSTOMER_MAIL_EVENTS.GENERATED;
  return generated !== CUSTOMER_MAIL_EVENTS.SENT;
}

export function copiedIsNotSent(): boolean {
  const copied: string = CUSTOMER_MAIL_EVENTS.COPIED;
  return copied !== CUSTOMER_MAIL_EVENTS.SENT;
}

export function milestoneLabel(milestone: CustomerMailMilestone): string {
  return CUSTOMER_MAIL_MILESTONE_LABELS[milestone];
}
