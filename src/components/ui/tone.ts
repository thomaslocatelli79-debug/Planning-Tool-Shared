/**
 * Mappa dei toni semaforici in classi Tailwind.
 * Il colore non e' mai l'unica informazione: ogni componente mostra sempre
 * anche testo e icona.
 */
import type { Tone } from "@/lib/domain/enums";

export const TONE_BADGE: Record<Tone, string> = {
  verde: "bg-emerald-100 text-emerald-900 ring-emerald-300",
  giallo: "bg-amber-100 text-amber-950 ring-amber-400",
  rosso: "bg-rose-100 text-rose-950 ring-rose-400",
  blu: "bg-sky-100 text-sky-950 ring-sky-400",
  grigio: "bg-slate-100 text-slate-700 ring-slate-300",
  arancione: "bg-orange-100 text-orange-950 ring-orange-400",
};

export const TONE_PANEL: Record<Tone, string> = {
  verde: "bg-emerald-50 border-emerald-300 text-emerald-950",
  giallo: "bg-amber-50 border-amber-300 text-amber-950",
  rosso: "bg-rose-50 border-rose-300 text-rose-950",
  blu: "bg-sky-50 border-sky-300 text-sky-950",
  grigio: "bg-slate-50 border-slate-300 text-slate-800",
  arancione: "bg-orange-50 border-orange-300 text-orange-950",
};

export const TONE_DOT: Record<Tone, string> = {
  verde: "bg-emerald-600",
  giallo: "bg-amber-500",
  rosso: "bg-rose-600",
  blu: "bg-sky-600",
  grigio: "bg-slate-400",
  arancione: "bg-orange-500",
};

export const TONE_BAR: Record<Tone, string> = {
  verde: "bg-emerald-600",
  giallo: "bg-amber-500",
  rosso: "bg-rose-600",
  blu: "bg-sky-600",
  grigio: "bg-slate-400",
  arancione: "bg-orange-500",
};

/** Icona testuale associata al tono, per non dipendere dal solo colore. */
export const TONE_SYMBOL: Record<Tone, string> = {
  verde: "OK",
  giallo: "!",
  rosso: "STOP",
  blu: "i",
  grigio: "-",
  arancione: "!",
};

export function readinessTone(percent: number, blocking: number): Tone {
  if (blocking > 0) return "rosso";
  if (percent >= 100) return "verde";
  if (percent >= 60) return "giallo";
  return "grigio";
}
