"use client";

import { useEffect } from "react";
import { buttonClass } from "@/components/ui";

/**
 * Pagina di errore generica: mostra un messaggio comprensibile senza dettagli
 * tecnici. Il dettaglio resta nei log del server e nella console del browser.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[interfaccia]", error.message);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="max-w-lg rounded-xl border-2 border-rose-300 bg-rose-50 p-6 text-center">
        <p className="text-sm font-bold uppercase tracking-wide text-rose-800">
          Temporary problem
        </p>
        <h1 className="mt-2 text-2xl font-bold text-rose-950">
          The operation could not be completed
        </h1>
        <p className="mt-3 text-sm text-rose-900">
          Try again in a moment. If the problem continues, tell the
          administrator what you were doing.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={reset} className={buttonClass("primario", "grande")}>
            Try again
          </button>
          <a href="/dashboard" className={buttonClass("secondario", "grande")}>
            Back to the dashboard
          </a>
        </div>
      </div>
    </main>
  );
}
