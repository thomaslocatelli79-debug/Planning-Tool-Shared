import { z } from "zod";
import { collapseBlankLines } from "./placeholders";
import { eligibleMilestones } from "./eligibility";
import type { CustomerMailMilestone, CustomerMailSnapshot } from "./types";

export const POST_SALES_EMAIL_SETTING_KEY = "CUSTOMER_MAIL_POST_SALES_EMAIL";

export const COMPLETION_ATTACHMENT_SENTENCE =
  "A completamento delle attività, alleghiamo la documentazione relativa all'intervento.";

export const MISSING_POST_SALES_EMAIL_WARNING =
  "After-sales email is not configured. No address was inserted.";

export const INVALID_POST_SALES_EMAIL_WARNING =
  "After-sales email is not valid. No address was inserted.";

const postSalesEmailSchema = z.string().trim().email().max(160);

export function parsePostSalesEmail(raw: string | null | undefined): {
  email: string | null;
  invalid: boolean;
} {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { email: null, invalid: false };
  const parsed = postSalesEmailSchema.safeParse(trimmed);
  if (!parsed.success) return { email: null, invalid: true };
  return { email: parsed.data, invalid: false };
}

/** Rifiuta un indirizzo non vuoto e malformato. La stringa vuota è ammessa. */
export function validatePostSalesEmailInput(raw: string):
  | { ok: true; value: string }
  | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: "" };
  const parsed = postSalesEmailSchema.safeParse(trimmed);
  if (!parsed.success) {
    return {
      ok: false,
      message: "The after-sales email address is not valid.",
    };
  }
  return { ok: true, value: parsed.data };
}

export function isAuthoritativeCompletion(snapshot: CustomerMailSnapshot): boolean {
  return snapshot.projectStatus === "COMPLETATA" || snapshot.projectStatus === "ARCHIVIATA";
}

export function milestoneStateWarnings(
  snapshot: CustomerMailSnapshot,
  milestone: CustomerMailMilestone,
): string[] {
  const warnings: string[] = [];
  const completed = snapshot.projectStatus === "COMPLETATA";
  const archived = snapshot.projectStatus === "ARCHIVIATA";
  const cancelled = snapshot.projectStatus === "ANNULLATA";

  if (completed && snapshot.isPreplanning) {
    warnings.push(
      "Inconsistent status: the project is completed and still in preplanning. The status is not changed.",
    );
  }
  if (
    snapshot.planningStatus === "COMPLETATA" &&
    !completed &&
    !archived
  ) {
    warnings.push(
      "Planning is completed, but the project is not in the Completed status. Completion is not inferred from this data.",
    );
  }
  if (snapshot.schedaOperativaComplete && !completed && !archived && milestone === "COMPLETION") {
    warnings.push(
      "A complete Operational Sheet does not mean the installation is finished.",
    );
  }
  if (archived) {
    warnings.push(
      "The project is archived. Check that the communication is still appropriate. The status is not changed.",
    );
  }
  if (cancelled) {
    warnings.push(
      "The project is cancelled. The communication does not change the status.",
    );
  }
  if (!eligibleMilestones(snapshot).includes(milestone)) {
    warnings.push(
      "The chosen template does not match the project's current status. The choice remains possible; the status is not changed.",
    );
  }
  return warnings;
}

export function applyCompletionAttachmentSentence(
  body: string,
  enabled: boolean,
): string {
  const sentence = COMPLETION_ATTACHMENT_SENTENCE;
  const has = body.includes(sentence);
  if (!enabled) {
    if (!has) return body;
    return collapseBlankLines(body.replace(sentence, ""));
  }
  if (has) return body;
  const marker = "RingraziandoVi per la collaborazione";
  if (body.includes(marker)) {
    return collapseBlankLines(body.replace(marker, `${sentence}\n\n${marker}`));
  }
  return collapseBlankLines(`${body}\n\n${sentence}`);
}
