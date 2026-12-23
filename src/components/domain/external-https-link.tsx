"use client";

/**
 * Link HTTPS esterno: nel browser usa target=_blank;
 * in Tauri apre il browser di sistema. Errore visibile + copia collegamento.
 */
import { useState, type ReactNode } from "react";
import { isAllowedExternalHttpsUrl } from "@/lib/domain/external-https";
import { getTauriInvoke } from "@/lib/domain/desktop-shell";

export function ExternalHttpsLink({
  href,
  className,
  children,
  testId,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  testId?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const safe = isAllowedExternalHttpsUrl(href);

  async function onClick(event: React.MouseEvent<HTMLAnchorElement>) {
    setError(null);
    setCopied(false);
    if (!safe) {
      event.preventDefault();
      setError("Collegamento non valido.");
      return;
    }
    const invoke = getTauriInvoke();
    if (!invoke) return;
    event.preventDefault();
    try {
      await invoke("open_external_url", { url: href });
    } catch (cause) {
      const message =
        typeof cause === "string"
          ? cause
          : cause instanceof Error
            ? cause.message
            : "Impossibile aprire il collegamento nel browser.";
      setError(message);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
    } catch {
      setError("Copy failed. Select the link below and copy it.");
    }
  }

  if (!safe) {
    return (
      <span className="text-sm text-slate-500" data-testid={testId}>
        Mappa non disponibile
      </span>
    );
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
        data-testid={testId}
        onClick={(event) => void onClick(event)}
      >
        {children}
      </a>
      {error ? (
        <span className="max-w-xs text-xs font-medium text-rose-700" role="alert">
          {error}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => void copyLink()}
            data-testid={testId ? `${testId}-copy` : undefined}
          >
            {copied ? "Collegamento copiato" : "Copia collegamento"}
          </button>
          <span className="mt-1 block break-all font-normal text-slate-600">
            {href}
          </span>
        </span>
      ) : null}
    </span>
  );
}
