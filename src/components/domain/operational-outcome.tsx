/**
 * Riquadro dominante "ESITO OPERATIVO" della scheda commessa.
 * Una sola frase inequivocabile, poi le azioni mancanti con responsabile e
 * scadenza.
 */
import { AlertTriangle, CheckCircle2, Clock, Info, XCircle } from "lucide-react";
import type { OutcomeResult } from "@/lib/domain/outcome";
import { RESPONSIBILITY_LABELS } from "@/lib/domain/labels";
import { TONE_PANEL } from "@/components/ui/tone";
import { cn } from "@/lib/utils/cn";
import { formatDay } from "@/lib/utils/dates";

const ICONS = {
  verde: CheckCircle2,
  giallo: AlertTriangle,
  rosso: XCircle,
  blu: Clock,
  grigio: Info,
  arancione: AlertTriangle,
} as const;

export function OperationalOutcomeBox({ outcome }: { outcome: OutcomeResult }) {
  const Icon = ICONS[outcome.tone];

  return (
    <section
      aria-label="Operational outcome"
      className={cn("rounded-xl border-2 p-4 sm:p-5", TONE_PANEL[outcome.tone])}
    >
      <p className="text-xs font-bold uppercase tracking-widest opacity-80">
        Operational outcome
      </p>
      <p className="mt-1 flex items-start gap-2 text-xl font-extrabold leading-tight sm:text-2xl">
        <Icon className="mt-0.5 size-6 shrink-0" aria-hidden="true" />
        <span>{outcome.message}</span>
      </p>

      {outcome.missing.length > 0 ? (
        <div className="mt-4">
          <p className="text-sm font-bold uppercase tracking-wide opacity-80">
            Still required ({outcome.missing.length})
          </p>
          <ul className="mt-2 space-y-1.5">
            {outcome.missing.map((item, index) => (
              <li
                key={`${item.code}-${index}`}
                className="flex flex-wrap items-baseline gap-x-2 rounded-lg bg-white/70 px-3 py-2 text-sm"
              >
                <span className="font-semibold">{item.label}</span>
                <span className="rounded bg-slate-900/10 px-1.5 py-0.5 text-xs font-bold uppercase">
                  {RESPONSIBILITY_LABELS[item.responsibility]}
                </span>
                {item.ownerName ? (
                  <span className="text-xs">Owner: {item.ownerName}</span>
                ) : null}
                {item.dueDate ? (
                  <span className="text-xs font-medium">
                    by {formatDay(item.dueDate)}
                  </span>
                ) : null}
                {item.hint ? (
                  <span className="w-full text-xs opacity-80">{item.hint}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-3 text-sm font-medium">
          No missing actions: every prerequisite is closed.
        </p>
      )}
    </section>
  );
}
