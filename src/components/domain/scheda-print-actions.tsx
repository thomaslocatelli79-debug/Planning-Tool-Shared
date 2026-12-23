"use client";

/**
 * Pulsanti STAMPA / CREA PDF per Scheda Operativa.
 * CREA PDF apre un'anteprima nella stessa finestra, anche in WebView2.
 */
import { useEffect, useRef, useState } from "react";
import { Printer, FileDown } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { isTauriDesktopShell } from "@/lib/domain/desktop-shell";
import {
  interpretPdfResponse,
  PDF_PREVIEW_PRINT_FAILURE,
} from "@/lib/domain/pdf-preview";
import { printViewHref } from "@/lib/domain/scheda-print";

export { printViewHref };

export function openPrintView(projectId: string): { opened: boolean; href: string } {
  const href = printViewHref(projectId, true);
  if (typeof window === "undefined") return { opened: false, href };
  if (isTauriDesktopShell()) {
    window.location.assign(href);
    return { opened: true, href };
  }
  // Non usare "noopener" qui: window.open restituirebbe null anche se il tab è aperto.
  const popup = window.open(href, "_blank", "noreferrer");
  if (!popup) {
    return { opened: false, href };
  }
  return { opened: true, href };
}

export function SchedaPrintActions({
  projectId,
}: {
  projectId: string;
}) {
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ url: string; filename: string } | null>(
    null,
  );

  function closePreview() {
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current.url);
      return null;
    });
  }

  async function createPdf() {
    setPdfError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/scheda-operativa/${projectId}/pdf`, {
        method: "GET",
        credentials: "same-origin",
      });
      if (!res.ok) {
        let serverError: string | null = null;
        try {
          const data = (await res.json()) as { error?: string };
          serverError = data.error ?? null;
        } catch {
          serverError = null;
        }
        const interpreted = interpretPdfResponse({
          ok: false,
          status: res.status,
          byteLength: 0,
          contentDisposition: null,
          serverError,
        });
        if (!interpreted.ok) setPdfError(interpreted.message);
        return;
      }
      const blob = await res.blob();
      const interpreted = interpretPdfResponse({
        ok: true,
        status: res.status,
        byteLength: blob.size,
        contentDisposition: res.headers.get("Content-Disposition"),
      });
      if (!interpreted.ok) {
        setPdfError(interpreted.message);
        return;
      }
      closePreview();
      setPreview({
        url: URL.createObjectURL(blob),
        filename: interpreted.filename,
      });
    } catch {
      const interpreted = interpretPdfResponse({
        ok: false,
        status: 0,
        byteLength: 0,
        contentDisposition: null,
      });
      if (!interpreted.ok) setPdfError(interpreted.message);
    } finally {
      setBusy(false);
    }
  }

  function onPrintClick() {
    setPrintError(null);
    try {
      const result = openPrintView(projectId);
      if (!result.opened) {
        setPrintError(
          "The print view could not be opened. Use the link below.",
        );
      }
    } catch {
      setPrintError(
        "The print view could not be opened. Use the link below.",
      );
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={buttonClass("secondario", "normale")}
        data-testid="scheda-stampa"
        onClick={onPrintClick}
      >
        <Printer className="size-4" aria-hidden />
        Print
      </button>
      <button
        type="button"
        className={buttonClass("secondario", "normale")}
        data-testid="scheda-crea-pdf"
        disabled={busy}
        onClick={() => void createPdf()}
      >
        <FileDown className="size-4" aria-hidden />
        {busy ? "PDF…" : "Create PDF"}
      </button>
      {pdfError ? (
        <p className="w-full text-sm font-medium text-rose-700" role="alert">
          {pdfError}
        </p>
      ) : null}
      {printError ? (
        <p className="w-full text-sm font-medium text-rose-700" role="alert">
          {printError}{" "}
          <a className="underline" href={printViewHref(projectId, true)}>
            Open print view
          </a>
        </p>
      ) : null}
      {preview ? (
        <PdfPreviewDialog
          url={preview.url}
          filename={preview.filename}
          onClose={closePreview}
        />
      ) : null}
    </div>
  );
}

function PdfPreviewDialog({
  url,
  filename,
  onClose,
}: {
  url: string;
  filename: string;
  onClose: () => void;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [framePrintError, setFramePrintError] = useState<string | null>(null);

  function printPreview() {
    setFramePrintError(null);
    const frame = frameRef.current;
    try {
      if (!frame?.contentWindow) {
        setFramePrintError(PDF_PREVIEW_PRINT_FAILURE);
        return;
      }
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch {
      setFramePrintError(PDF_PREVIEW_PRINT_FAILURE);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-slate-950/60 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="PDF preview"
      data-testid="pdf-preview"
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3 py-2">
          <p className="mr-auto text-sm font-semibold text-slate-900">
            Generated document
          </p>
          <button
            type="button"
            className={buttonClass("secondario", "normale")}
            onClick={printPreview}
            data-testid="pdf-preview-print"
          >
            <Printer className="size-4" aria-hidden />
            Print
          </button>
          <a
            className={buttonClass("secondario", "normale")}
            href={url}
            download={filename}
            data-testid="pdf-preview-save"
          >
            Save a copy
          </a>
          <button
            type="button"
            className={buttonClass("primario", "normale")}
            onClick={onClose}
            data-testid="pdf-preview-close"
          >
            Close
          </button>
        </div>
        {framePrintError ? (
          <p
            className="border-b border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
            role="alert"
          >
            {framePrintError}
          </p>
        ) : null}
        <iframe
          ref={frameRef}
          title="Operational Sheet preview"
          src={url}
          className="min-h-0 w-full flex-1 bg-slate-100"
          data-testid="pdf-preview-frame"
        />
      </div>
    </div>
  );
}

export function StampaPageToolbar({
  projectId,
}: {
  projectId: string;
}) {
  const [printError, setPrintError] = useState<string | null>(null);

  function invokePrint() {
    setPrintError(null);
    try {
      window.print();
    } catch {
      setPrintError(
        "The Windows print window could not be opened. Use Ctrl+P.",
      );
    }
  }

  return (
    <div className="no-print mb-4 flex flex-wrap gap-2">
      <button
        type="button"
        className={buttonClass("primario", "normale")}
        onClick={invokePrint}
        data-testid="stampa-window-print"
      >
        <Printer className="size-4" aria-hidden />
        Print now
      </button>
      <a
        href={`/commesse/${projectId}?sezione=operativa`}
        className={buttonClass("secondario", "normale")}
      >
        Back to the sheet
      </a>
      {printError ? (
        <p className="w-full text-sm font-medium text-rose-700" role="alert">
          {printError}
        </p>
      ) : null}
    </div>
  );
}

export function AutoPrintOnLoad() {
  useEffect(() => {
    if (!isTauriDesktopShell()) return;
    const timer = window.setTimeout(() => {
      try {
        window.print();
      } catch {
        /* toolbar resta il fallback visibile */
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, []);
  return null;
}
