/**
 * Persistenza Master Template su AppSetting esistente (nessuna migration).
 * Chiavi dedicate, non nel catalogo impostazioni numeriche/corte.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { asIssueCategory } from "@/lib/domain/coerce";
import { ISSUE_CATEGORY_MAIL_LABELS } from "@/lib/domain/labels";
import {
  composeMasterBody,
  CUSTOMER_MAIL_MILESTONES,
  DEFAULT_CUSTOMER_MAIL_TEMPLATES,
  generateCustomerMailDraft,
  parsePostSalesEmail,
  POST_SALES_EMAIL_SETTING_KEY,
  prepareCustomerMailSelection,
  resolveMasterTemplates,
  validatePostSalesEmailInput,
  validateTemplatePlaceholders,
  type CatalogLabelMaps,
  type CustomerCausedIssue,
  type CustomerMailMilestone,
  type CustomerMailSnapshot,
  type GeneratedCustomerMail,
  type MasterTemplate,
  type MasterTemplateRegistry,
} from "@/lib/domain/customer-mail";
import { AppError } from "@/lib/errors";
import { parseJsonStringArray } from "@/lib/domain/simplified-readiness";
import { loadRuntimeMenus } from "@/lib/services/config-options";
import { settings } from "@/lib/services/settings";

export const CUSTOMER_MAIL_SETTING_KEYS: Record<
  CustomerMailMilestone,
  {
    subject: string;
    intro: string;
    main: string;
    closing: string;
    body: string;
    label: string;
  }
> = {
  PREPLANNING: {
    subject: "CUSTOMER_MAIL_PREPLANNING_SUBJECT",
    intro: "CUSTOMER_MAIL_PREPLANNING_INTRO",
    main: "CUSTOMER_MAIL_PREPLANNING_MAIN",
    closing: "CUSTOMER_MAIL_PREPLANNING_CLOSING",
    body: "CUSTOMER_MAIL_PREPLANNING_BODY",
    label: "Mail cliente — prepianificazione",
  },
  INSTALLATION_PLANNED: {
    subject: "CUSTOMER_MAIL_INSTALLATION_SUBJECT",
    intro: "CUSTOMER_MAIL_INSTALLATION_INTRO",
    main: "CUSTOMER_MAIL_INSTALLATION_MAIN",
    closing: "CUSTOMER_MAIL_INSTALLATION_CLOSING",
    body: "CUSTOMER_MAIL_INSTALLATION_BODY",
    label: "Mail cliente — installazione pianificata",
  },
  CUSTOMER_PROBLEM: {
    subject: "CUSTOMER_MAIL_PROBLEM_SUBJECT",
    intro: "CUSTOMER_MAIL_PROBLEM_INTRO",
    main: "CUSTOMER_MAIL_PROBLEM_MAIN",
    closing: "CUSTOMER_MAIL_PROBLEM_CLOSING",
    body: "CUSTOMER_MAIL_PROBLEM_BODY",
    label: "Mail cliente — problema a carico cliente",
  },
  COMPLETION: {
    subject: "CUSTOMER_MAIL_COMPLETION_SUBJECT",
    intro: "CUSTOMER_MAIL_COMPLETION_INTRO",
    main: "CUSTOMER_MAIL_COMPLETION_MAIN",
    closing: "CUSTOMER_MAIL_COMPLETION_CLOSING",
    body: "CUSTOMER_MAIL_COMPLETION_BODY",
    label: "Mail cliente — completamento lavori",
  },
};

const ALL_TEMPLATE_KEYS = CUSTOMER_MAIL_MILESTONES.flatMap((milestone) => {
  const keys = CUSTOMER_MAIL_SETTING_KEYS[milestone];
  return [keys.subject, keys.intro, keys.main, keys.closing, keys.body];
});

export function isCustomerMailTemplateKey(key: string): boolean {
  return ALL_TEMPLATE_KEYS.includes(key);
}

function menusToLabelMap(
  rows: Array<{ code: string; label: string }> | undefined,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const row of rows ?? []) {
    if (row.code && row.label) out[row.code] = row.label;
  }
  return out;
}

export async function loadMasterTemplates(): Promise<MasterTemplateRegistry> {
  const loaded = await loadMasterTemplatesDetailed();
  return loaded.registry;
}

export async function loadMasterTemplatesDetailed(): Promise<{
  registry: MasterTemplateRegistry;
  warnings: string[];
}> {
  const rows = await prisma.appSetting.findMany({
    where: { key: { in: ALL_TEMPLATE_KEYS } },
    select: { key: true, value: true },
  });
  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  const stored: Parameters<typeof resolveMasterTemplates>[0] = {};
  for (const milestone of CUSTOMER_MAIL_MILESTONES) {
    const keys = CUSTOMER_MAIL_SETTING_KEYS[milestone];
    const hasAny =
      byKey.has(keys.subject) ||
      byKey.has(keys.intro) ||
      byKey.has(keys.main) ||
      byKey.has(keys.closing) ||
      byKey.has(keys.body);
    if (!hasAny) continue;
    stored[milestone] = {
      subject: byKey.has(keys.subject) ? (byKey.get(keys.subject) ?? "") : undefined,
      intro: byKey.has(keys.intro) ? (byKey.get(keys.intro) ?? "") : undefined,
      main: byKey.has(keys.main) ? (byKey.get(keys.main) ?? "") : undefined,
      closing: byKey.has(keys.closing) ? (byKey.get(keys.closing) ?? "") : undefined,
      body: byKey.has(keys.body) ? (byKey.get(keys.body) ?? "") : undefined,
    };
  }
  return resolveMasterTemplates(stored);
}

async function upsertSetting(
  tx: Prisma.TransactionClient,
  args: {
    key: string;
    value: string;
    label: string;
    description: string;
    userId: string;
  },
) {
  await tx.appSetting.upsert({
    where: { key: args.key },
    update: { value: args.value, updatedById: args.userId },
    create: {
      key: args.key,
      value: args.value,
      label: args.label,
      description: args.description,
      group: "COMUNICAZIONE_CLIENTE",
      valueType: "TESTO",
      updatedById: args.userId,
    },
  });
}

export async function saveMasterTemplate(args: {
  milestone: CustomerMailMilestone;
  subject: string;
  intro?: string;
  main?: string;
  closing?: string;
  body?: string;
  userId: string;
}): Promise<void> {
  const subject = args.subject.trim();
  const intro = (args.intro ?? "").trim();
  const main = (args.main ?? "").trim();
  const closing = (args.closing ?? "").trim();
  const legacyBody = (args.body ?? "").trim();
  const body =
    composeMasterBody({ intro, main, closing }) || legacyBody;
  if (!subject) throw new AppError("The template subject is required.");
  if (!intro && !main && !closing && !body) {
    throw new AppError("The template text is required.");
  }
  const check = validateTemplatePlaceholders(subject, intro, main, closing, body);
  if (!check.ok) {
    throw new AppError(
      `Placeholders not allowed: ${check.unknown.join(", ")}.`,
    );
  }
  const keys = CUSTOMER_MAIL_SETTING_KEYS[args.milestone];

  await prisma.$transaction(async (tx) => {
    await upsertSetting(tx, {
      key: keys.subject,
      value: subject,
      label: `${keys.label} — oggetto`,
      description: "Master template oggetto mail cliente.",
      userId: args.userId,
    });
    await upsertSetting(tx, {
      key: keys.intro,
      value: intro,
      label: `${keys.label} — introduzione`,
      description: "Master template introduzione mail cliente.",
      userId: args.userId,
    });
    await upsertSetting(tx, {
      key: keys.main,
      value: main,
      label: `${keys.label} — testo principale`,
      description: "Master template testo principale mail cliente.",
      userId: args.userId,
    });
    await upsertSetting(tx, {
      key: keys.closing,
      value: closing,
      label: `${keys.label} — chiusura`,
      description: "Master template chiusura mail cliente.",
      userId: args.userId,
    });
    await upsertSetting(tx, {
      key: keys.body,
      value: body,
      label: `${keys.label} — corpo`,
      description: "Master template corpo mail cliente (legacy/compatibilità).",
      userId: args.userId,
    });
  });
}

export async function resetMasterTemplate(
  milestone: CustomerMailMilestone,
  userId: string,
): Promise<void> {
  const defaults = DEFAULT_CUSTOMER_MAIL_TEMPLATES[milestone];
  await saveMasterTemplate({
    milestone,
    subject: defaults.subject,
    intro: defaults.intro,
    main: defaults.main,
    closing: defaults.closing,
    body: defaults.body,
    userId,
  });
}

function toCustomerIssues(
  rows: Array<{
    id: string;
    category: string;
    description: string;
    requiredAction: string | null;
    occurredAt: Date;
    impactsPlanning: boolean;
    proposedNewDate: Date | null;
    responsibility: string;
    status: string;
    deletedAt: Date | null;
  }>,
): CustomerCausedIssue[] {
  return rows
    .filter(
      (row) =>
        !row.deletedAt &&
        (row.status === "APERTO" || row.status === "IN_GESTIONE") &&
        row.responsibility === "CLIENTE",
    )
    .map((row) => {
      const category = asIssueCategory(row.category);
      return {
        id: row.id,
        category,
        categoryLabel: ISSUE_CATEGORY_MAIL_LABELS[category],
        description: row.description,
        requiredAction: row.requiredAction,
        occurredAt: row.occurredAt,
        impactsPlanning: row.impactsPlanning,
        proposedNewDate: row.proposedNewDate,
      };
    });
}

function runtimeCatalogLabels(
  menus: Awaited<ReturnType<typeof loadRuntimeMenus>>,
): CatalogLabelMaps {
  return {
    electrical: menusToLabelMap(menus.ELECTRICAL_WORK),
    civil: menusToLabelMap(menus.CIVIL_WORK),
    liftTypes: menusToLabelMap(menus.LIFT_EQUIPMENT),
  };
}

export function snapshotFromProject(
  project: {
    id: string;
    code: string;
    customerName: string;
    city: string;
    siteAddress: string;
    contactEmail: string | null;
    contactName?: string | null;
    title?: string | null;
    status?: string | null;
    planningStatus?: string | null;
    isPreplanning: boolean;
    plannedStart: Date | null;
    liftingResponsibility: string | null;
    liftingEquipmentTypesJson: unknown;
    liftingOtherText?: string | null;
    unloadingStatus: string | null;
    unloadingResponsibility: string | null;
    deliveryStatus: string | null;
    electricalPreparationsJson?: unknown;
    electricalOtherText?: string | null;
    civilPreparationsJson?: unknown;
    civilOtherText?: string | null;
    otherWorksNote?: string | null;
    issues?: Array<{
      id: string;
      category: string;
      description: string;
      requiredAction: string | null;
      occurredAt: Date;
      impactsPlanning: boolean;
      proposedNewDate: Date | null;
      responsibility: string;
      status: string;
      deletedAt: Date | null;
    }>;
    planner?: { fullName: string } | null;
  },
    extras?: {
    companyLabel?: string;
    catalogLabels?: CatalogLabelMaps;
    plannerName?: string;
    postSalesEmail?: string | null;
    postSalesEmailInvalid?: boolean;
  },
): CustomerMailSnapshot {
  return {
    projectId: project.id,
    projectCode: project.code,
    customerName: project.customerName,
    siteName: project.city,
    siteAddress: project.siteAddress,
    contactEmail: project.contactEmail,
    customerContactName: (project.contactName ?? "").trim(),
    plannerName:
      extras?.plannerName?.trim() || project.planner?.fullName?.trim() || "",
    companyLabel: extras?.companyLabel?.trim() || "Azienda",
    projectTitle: (project.title ?? "").trim(),
    projectStatus: (project.status ?? "").trim(),
    planningStatus: (project.planningStatus ?? "").trim(),
    postSalesEmail: extras?.postSalesEmail ?? null,
    postSalesEmailInvalid: extras?.postSalesEmailInvalid,
    schedaOperativaComplete: false,
    isPreplanning: project.isPreplanning,
    plannedStart: project.plannedStart,
    liftingResponsibility: project.liftingResponsibility ?? "",
    liftingTypes: parseJsonStringArray(project.liftingEquipmentTypesJson),
    liftingOtherText: project.liftingOtherText ?? "",
    unloadingCode:
      (project.unloadingStatus ?? "").trim() ||
      (project.unloadingResponsibility ?? "").trim(),
    unloadingResponsibility: project.unloadingResponsibility ?? "",
    deliveryStatus: project.deliveryStatus ?? "",
    electricalPreparations: parseJsonStringArray(
      project.electricalPreparationsJson,
    ),
    electricalOtherText: project.electricalOtherText ?? "",
    civilPreparations: parseJsonStringArray(project.civilPreparationsJson),
    civilOtherText: project.civilOtherText ?? "",
    otherWorksNote: project.otherWorksNote ?? "",
    customerIssues: toCustomerIssues(project.issues ?? []),
    catalogLabels: extras?.catalogLabels,
  };
}

export async function loadPostSalesEmail(): Promise<{
  email: string | null;
  invalid: boolean;
  stored: string;
}> {
  const row = await prisma.appSetting.findUnique({
    where: { key: POST_SALES_EMAIL_SETTING_KEY },
    select: { value: true },
  });
  const stored = row?.value ?? "";
  const parsed = parsePostSalesEmail(stored);
  return { ...parsed, stored };
}

export async function savePostSalesEmail(args: {
  value: string;
  userId: string;
}): Promise<void> {
  const checked = validatePostSalesEmailInput(args.value);
  if (!checked.ok) throw new AppError(checked.message);
  await prisma.appSetting.upsert({
    where: { key: POST_SALES_EMAIL_SETTING_KEY },
    update: { value: checked.value, updatedById: args.userId },
    create: {
      key: POST_SALES_EMAIL_SETTING_KEY,
      value: checked.value,
      label: "Email assistenza post vendita",
      description:
        "Indirizzo mostrato nella mail di completamento lavori. Vuoto se non ancora definito.",
      group: "COMUNICAZIONE_CLIENTE",
      valueType: "TESTO",
      updatedById: args.userId,
    },
  });
}

export async function generateDraftForProject(args: {
  project: Parameters<typeof snapshotFromProject>[0];
  milestone?: CustomerMailMilestone | null;
  preferProblem?: boolean;
  includeAttachmentSentence?: boolean;
}): Promise<{
  snapshot: CustomerMailSnapshot;
  eligible: CustomerMailMilestone[];
  suggested: CustomerMailMilestone | null;
  selected: CustomerMailMilestone | null;
  draft: GeneratedCustomerMail | null;
}> {
  const [companyLabel, menus, postSales] = await Promise.all([
    settings.companyLabel(),
    loadRuntimeMenus([
      "ELECTRICAL_WORK",
      "CIVIL_WORK",
      "LIFT_EQUIPMENT",
    ]),
    loadPostSalesEmail(),
  ]);
  const snapshot = snapshotFromProject(args.project, {
    companyLabel,
    catalogLabels: runtimeCatalogLabels(menus),
    postSalesEmail: postSales.email,
    postSalesEmailInvalid: postSales.invalid,
  });
  const selection = prepareCustomerMailSelection({
    snapshot,
    requested: args.milestone,
    preferProblem: args.preferProblem,
  });
  if (!selection.selected) {
    return { snapshot, ...selection, draft: null };
  }
  const loaded = await loadMasterTemplatesDetailed();
  const draft = generateCustomerMailDraft({
    milestone: selection.selected,
    snapshot,
    templates: loaded.registry,
    preferProblem: args.preferProblem,
    includeAttachmentSentence: args.includeAttachmentSentence,
  });
  if (loaded.warnings.length > 0) {
    draft.warnings = [...new Set([...loaded.warnings, ...draft.warnings])];
  }
  return { snapshot, ...selection, draft };
}

export function templateFields(template: MasterTemplate): {
  subject: string;
  intro: string;
  main: string;
  closing: string;
} {
  return {
    subject: template.subject,
    intro: template.intro,
    main: template.main,
    closing: template.closing,
  };
}
