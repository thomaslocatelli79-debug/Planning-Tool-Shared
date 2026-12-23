/**
 * Grafico a barre orizzontali, leggibile anche su smartphone.
 * Nessuna libreria esterna: solo valori, etichette e percentuali.
 */
import type { Tone } from "@/lib/domain/enums";
import { TONE_BAR } from "./tone";
import { cn } from "@/lib/utils/cn";

export type BarDatum = {
  label: string;
  value: number;
  tone?: Tone;
  hint?: string;
};

export function BarChart({
  data,
  unit = "",
  emptyMessage = "No data in the selected period.",
  max,
}: {
  data: BarDatum[];
  unit?: string;
  emptyMessage?: string;
  max?: number;
}) {
  if (data.length === 0) {
    return <p className="text-sm text-slate-600">{emptyMessage}</p>;
  }

  const highest = max ?? Math.max(...data.map((item) => item.value), 1);

  return (
    <ul className="space-y-2">
      {data.map((item) => {
        const width = Math.max(2, Math.round((item.value / highest) * 100));
        return (
          <li key={item.label}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="min-w-0 truncate font-medium text-slate-800">
                {item.label}
              </span>
              <span className="shrink-0 font-bold text-slate-900">
                {item.value}
                {unit}
              </span>
            </div>
            <div className="mt-0.5 h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={cn("h-full rounded-full", TONE_BAR[item.tone ?? "blu"])}
                style={{ width: `${width}%` }}
              />
            </div>
            {item.hint ? (
              <p className="mt-0.5 text-xs text-slate-500">{item.hint}</p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
