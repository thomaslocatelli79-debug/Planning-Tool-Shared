/**
 * Anteprima PDF nella stessa finestra.
 * Nessun target=_blank e nessun window.open: WebView2 non mostra un download silenzioso.
 */

export const PDF_PREVIEW_MODE = "in-app" as const;

export const PDF_PREVIEW_FAILURE =
  "The PDF could not be created. You can use Print.";

export const PDF_PREVIEW_EMPTY =
  "The generated PDF is empty. You can use Print.";

export const PDF_PREVIEW_PRINT_FAILURE =
  "Printing could not be started from this preview. Save a copy or use Print.";

export function pdfFilenameFromContentDisposition(header: string | null): string {
  const match = /filename="([^"]+)"/i.exec(header ?? "");
  const name = match?.[1]?.trim();
  return name || "SchedaOperativa.pdf";
}

export function interpretPdfResponse(input: {
  ok: boolean;
  status: number;
  byteLength: number;
  contentDisposition: string | null;
  serverError?: string | null;
}):
  | { ok: true; mode: typeof PDF_PREVIEW_MODE; filename: string }
  | { ok: false; message: string } {
  if (!input.ok) {
    const server = input.serverError?.trim();
    if (server) return { ok: false, message: server };
    if (input.status === 401 || input.status === 403) {
      return { ok: false, message: "You are not allowed to create this PDF." };
    }
    return { ok: false, message: PDF_PREVIEW_FAILURE };
  }
  if (input.byteLength <= 0) {
    return { ok: false, message: PDF_PREVIEW_EMPTY };
  }
  return {
    ok: true,
    mode: PDF_PREVIEW_MODE,
    filename: pdfFilenameFromContentDisposition(input.contentDisposition),
  };
}
