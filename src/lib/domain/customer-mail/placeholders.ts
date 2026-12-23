import {
  CUSTOMER_MAIL_PLACEHOLDERS,
  type CustomerMailPlaceholder,
} from "./types";

const PLACEHOLDER_SET = new Set<string>(CUSTOMER_MAIL_PLACEHOLDERS);
const TOKEN_RE = /\{\{\s*([A-Z][A-Z0-9_]*)\s*\}\}/g;

export function extractPlaceholders(text: string): string[] {
  const found = new Set<string>();
  const re = new RegExp(TOKEN_RE.source, "g");
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match[1]) found.add(match[1]);
  }
  return [...found];
}

export function isAllowedPlaceholder(name: string): name is CustomerMailPlaceholder {
  return PLACEHOLDER_SET.has(name);
}

export function validateTemplatePlaceholders(
  subject: string,
  ...parts: string[]
): { ok: true } | { ok: false; unknown: string[] } {
  const used = [
    ...extractPlaceholders(subject),
    ...parts.flatMap((part) => extractPlaceholders(part)),
  ];
  const unknown = [...new Set(used.filter((name) => !PLACEHOLDER_SET.has(name)))];
  if (unknown.length > 0) return { ok: false, unknown };
  return { ok: true };
}

export function renderTemplate(
  template: string,
  values: Partial<Record<CustomerMailPlaceholder, string>>,
): { text: string; unresolved: string[] } {
  const unresolved: string[] = [];
  const text = template.replace(TOKEN_RE, (_full, name: string) => {
    if (!PLACEHOLDER_SET.has(name)) {
      unresolved.push(name);
      return "";
    }
    const value = values[name as CustomerMailPlaceholder];
    if (value == null || value.trim() === "") {
      unresolved.push(name);
      return "";
    }
    return value;
  });
  return { text: collapseBlankLines(text), unresolved: [...new Set(unresolved)] };
}

export function collapseBlankLines(text: string): string {
  return text
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function assertNoUnresolvedTokens(text: string): boolean {
  return !/\{\{\s*[A-Z][A-Z0-9_]*\s*\}\}/.test(text);
}
