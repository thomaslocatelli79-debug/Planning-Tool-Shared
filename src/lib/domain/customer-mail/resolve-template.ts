import { composeMasterBody, DEFAULT_CUSTOMER_MAIL_TEMPLATES } from "./defaults";
import { validateTemplatePlaceholders } from "./placeholders";
import {
  CUSTOMER_MAIL_MILESTONES,
  type CustomerMailMilestone,
  type MasterTemplate,
  type MasterTemplateRegistry,
} from "./types";

export type StoredTemplateSlice = {
  subject?: string | null;
  intro?: string | null;
  main?: string | null;
  closing?: string | null;
  body?: string | null;
};

export function cloneRegistry(
  source: MasterTemplateRegistry = DEFAULT_CUSTOMER_MAIL_TEMPLATES,
): MasterTemplateRegistry {
  const registry = {} as MasterTemplateRegistry;
  for (const milestone of CUSTOMER_MAIL_MILESTONES) {
    registry[milestone] = { ...source[milestone] };
  }
  return registry;
}

export function normalizeMasterTemplate(
  milestone: CustomerMailMilestone,
  input: StoredTemplateSlice,
): MasterTemplate {
  const subject = (input.subject ?? "").trim();
  const intro = (input.intro ?? "").trim();
  const main = (input.main ?? "").trim();
  const closing = (input.closing ?? "").trim();
  const body = (input.body ?? "").trim();
  if (!intro && !main && !closing && body) {
    return {
      milestone,
      subject,
      intro: "",
      main: body,
      closing: "",
      body,
    };
  }
  const composed = composeMasterBody({ intro, main, closing }) || body;
  return {
    milestone,
    subject,
    intro,
    main,
    closing,
    body: composed,
  };
}

export function isUsableMasterTemplate(template: MasterTemplate): boolean {
  if (!template.subject.trim()) return false;
  if (!template.intro.trim() && !template.main.trim() && !template.closing.trim() && !template.body.trim()) {
    return false;
  }
  return validateTemplatePlaceholders(
    template.subject,
    template.intro,
    template.main,
    template.closing,
    template.body,
  ).ok;
}

export function resolveMilestoneTemplate(
  milestone: CustomerMailMilestone,
  stored?: StoredTemplateSlice | string | null,
  storedBody?: string | null,
): { template: MasterTemplate; usedFallback: boolean; reason: string | null } {
  const fallback = { ...DEFAULT_CUSTOMER_MAIL_TEMPLATES[milestone] };
  const slice: StoredTemplateSlice =
    typeof stored === "string" || stored == null
      ? { subject: typeof stored === "string" ? stored : undefined, body: storedBody }
      : stored;
  const hadStoredValue = Object.values(slice).some((value) => value != null);
  const template = normalizeMasterTemplate(milestone, slice);
  if (!isUsableMasterTemplate(template)) {
    return {
      template: fallback,
      usedFallback: hadStoredValue,
      reason: hadStoredValue
        ? "Custom template is empty or not valid: the default Master Template was used."
        : null,
    };
  }
  return {
    template,
    usedFallback: false,
    reason: null,
  };
}

export function resolveMasterTemplates(
  stored: Partial<Record<CustomerMailMilestone, StoredTemplateSlice>>,
): {
  registry: MasterTemplateRegistry;
  warnings: string[];
} {
  const registry = cloneRegistry();
  const warnings: string[] = [];
  for (const milestone of CUSTOMER_MAIL_MILESTONES) {
    const resolved = resolveMilestoneTemplate(milestone, stored[milestone]);
    registry[milestone] = resolved.template;
    if (resolved.reason) warnings.push(`${milestone}: ${resolved.reason}`);
  }
  return { registry, warnings };
}
