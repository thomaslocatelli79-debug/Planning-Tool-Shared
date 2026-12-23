/**
 * Blocchi capacità non-commessa (Note #010).
 * Riusa TeamAvailability: NON_DISPONIBILE + category.
 */
export const CAPACITY_BLOCK_CATEGORIES = [
  { code: "SERVICE", label: "Service" },
  { code: "MALATTIA", label: "Unavailable / Sick leave" },
  { code: "FORMAZIONE", label: "Training" },
  { code: "FERIE", label: "Leave" },
  { code: "ALTRO", label: "Other", requiresText: true },
] as const;

export type CapacityBlockCategory =
  (typeof CAPACITY_BLOCK_CATEGORIES)[number]["code"];

export const CAPACITY_BLOCK_CATEGORY_CODES = CAPACITY_BLOCK_CATEGORIES.map(
  (c) => c.code,
) as unknown as [
  CapacityBlockCategory,
  ...CapacityBlockCategory[],
];

export function capacityBlockLabel(code: string | null | undefined): string {
  return (
    CAPACITY_BLOCK_CATEGORIES.find((c) => c.code === code)?.label ??
    "Non-project"
  );
}

export function capacityBlockRequiresText(code: string): boolean {
  return CAPACITY_BLOCK_CATEGORIES.some(
    (c) => c.code === code && "requiresText" in c && c.requiresText,
  );
}

/** Stili distinti per cella matrice (tutti visibilmente occupati). */
export const CAPACITY_BLOCK_CELL_CLASS: Record<CapacityBlockCategory, string> =
  {
    SERVICE:
      "bg-slate-500 text-white border-slate-800 bg-[repeating-linear-gradient(45deg,transparent,transparent_5px,rgba(255,255,255,0.12)_5px,rgba(255,255,255,0.12)_9px)]",
    MALATTIA:
      "bg-zinc-600 text-white border-zinc-900 bg-[repeating-linear-gradient(45deg,transparent,transparent_5px,rgba(255,255,255,0.12)_5px,rgba(255,255,255,0.12)_9px)]",
    FORMAZIONE: "bg-indigo-700 text-white border-indigo-950",
    FERIE: "bg-teal-700 text-white border-teal-950",
    ALTRO: "bg-slate-700 text-white border-slate-950",
  };
