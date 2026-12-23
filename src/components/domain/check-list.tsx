/**
 * Elenco dei controlli automatici rilevati, ordinati per gravita'.
 */
import { AlertTriangle, Info, ShieldAlert, TriangleAlert } from "lucide-react";
import type { Check } from "@/lib/domain/conflicts";
import { CHECK_SEVERITY_LABELS, CHECK_SEVERITY_TONES } from "@/lib/domain/labels";
import { TONE_PANEL } from "@/components/ui/tone";
import { cn } from "@/lib/utils/cn";

const ICONS = {
  BLOCCO: ShieldAlert,
  RISCHIO: TriangleAlert,
  AVVISO: AlertTriangle,
  INFORMAZIONE: Info,
} as const;

export function CheckList({ checks }: { checks: Check[] }) {
  if (checks.length === 0) {
    return (
      <p className="rounded-lg border-2 border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">
        No conflict found in the current data.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {checks.map((check, index) => {
        const Icon = ICONS[check.severity];
        return (
          <li
            key={`${check.code}-${index}`}
            className={cn(
              "rounded-lg border-2 px-3 py-2 text-sm",
              TONE_PANEL[CHECK_SEVERITY_TONES[check.severity]],
            )}
          >
            <p className="flex items-center gap-2 font-bold">
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="rounded bg-slate-900/10 px-1.5 py-0.5 text-xs uppercase">
                {CHECK_SEVERITY_LABELS[check.severity]}
              </span>
              {check.title}
            </p>
            <p className="mt-1">{check.detail}</p>
            {check.hint ? (
              <p className="mt-0.5 text-xs opacity-80">{check.hint}</p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
