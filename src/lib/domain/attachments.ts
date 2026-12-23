/**
 * Allegati operativi: solo metadati + riferimento esterno.
 * Nessun binario in SQLite / public / cartelle locali non gestite.
 */

export const ATTACHMENT_CATEGORIES = [
  "FOTO_SITO",
  "RILIEVO",
  "SCHEMA",
  "DOCUMENTO_TECNICO",
  "ALTRO",
] as const;
export type AttachmentCategory = (typeof ATTACHMENT_CATEGORIES)[number];

export const ATTACHMENT_CATEGORY_LABELS: Record<AttachmentCategory, string> = {
  FOTO_SITO: "Site photo",
  RILIEVO: "Survey",
  SCHEMA: "Diagram",
  DOCUMENTO_TECNICO: "Technical document",
  ALTRO: "Other",
};

export const ATTACHMENT_VISIBILITIES = [
  "INTERNO",
  "CONDIVISIBILE_INSTALLATORE",
] as const;
export type AttachmentVisibility = (typeof ATTACHMENT_VISIBILITIES)[number];

export const ATTACHMENT_VISIBILITY_LABELS: Record<AttachmentVisibility, string> =
  {
    INTERNO: "Internal (company only)",
    CONDIVISIBILE_INSTALLATORE: "Shareable with the installer",
  };

export const ATTACHMENT_PROVIDERS = [
  "NONE",
  "EXTERNAL_LINK",
  "SHAREPOINT_DEFERRED",
] as const;
export type AttachmentProvider = (typeof ATTACHMENT_PROVIDERS)[number];

export const ATTACHMENT_ALLOWED_EXTENSIONS = [
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "dwg",
  "dxf",
  "txt",
] as const;

export const ATTACHMENT_BLOCKED_EXTENSIONS = [
  "exe",
  "bat",
  "cmd",
  "com",
  "msi",
  "scr",
  "ps1",
  "js",
  "jar",
  "dll",
  "vbs",
  "wsf",
  "html",
  "htm",
  "svg",
] as const;

const MAX_DISPLAY_NAME = 180;
const DEFAULT_MAX_URL = 2000;

export function fileExtension(name: string): string {
  const base = name.trim().split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "";
  return base.slice(dot + 1).toLowerCase();
}

export function isBlockedAttachmentExtension(ext: string): boolean {
  return (ATTACHMENT_BLOCKED_EXTENSIONS as readonly string[]).includes(
    ext.toLowerCase(),
  );
}

export function isAllowedAttachmentExtension(ext: string): boolean {
  if (!ext) return false;
  if (isBlockedAttachmentExtension(ext)) return false;
  return (ATTACHMENT_ALLOWED_EXTENSIONS as readonly string[]).includes(ext);
}

export function validateExternalAttachmentUrl(
  raw: string,
  maxLength = DEFAULT_MAX_URL,
): { ok: true; url: string } | { ok: false; error: string } {
  const url = raw.trim();
  if (!url) return { ok: false, error: "Enter the link to the file." };
  if (url.length > maxLength) {
    return { ok: false, error: "The link is too long." };
  }
  const lower = url.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("file:") ||
    lower.startsWith("vbscript:")
  ) {
    return { ok: false, error: "This type of link is not allowed." };
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, error: "The link is not a valid URL." };
  }
  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      error: "Only HTTPS links are allowed (company repository).",
    };
  }
  return { ok: true, url: parsed.toString() };
}

export function validateAttachmentReference(input: {
  displayName: string;
  externalUrl: string;
  category: string;
  visibility: string;
  maxUrlLength?: number;
}): { ok: true } | { ok: false; error: string } {
  const name = input.displayName.trim();
  if (!name) return { ok: false, error: "Enter the file name." };
  if (name.length > MAX_DISPLAY_NAME) {
    return { ok: false, error: "The file name is too long." };
  }
  if (
    !(ATTACHMENT_CATEGORIES as readonly string[]).includes(input.category)
  ) {
    return { ok: false, error: "The attachment category is not valid." };
  }
  if (
    !(ATTACHMENT_VISIBILITIES as readonly string[]).includes(input.visibility)
  ) {
    return { ok: false, error: "The visibility is not valid." };
  }
  const ext = fileExtension(name);
  if (isBlockedAttachmentExtension(ext)) {
    return { ok: false, error: "Executable or disallowed file type." };
  }
  if (ext && !isAllowedAttachmentExtension(ext)) {
    return {
      ok: false,
      error: "Extension is not on the allow-list. Use PDF, images or technical documents.",
    };
  }
  const url = validateExternalAttachmentUrl(
    input.externalUrl,
    input.maxUrlLength ?? DEFAULT_MAX_URL,
  );
  if (!url.ok) return url;
  return { ok: true };
}

export function installerCanSeeAttachment(visibility: string): boolean {
  return visibility === "CONDIVISIBILE_INSTALLATORE";
}
