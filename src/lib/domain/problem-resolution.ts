/**
 * Catalogo risoluzione problemi (Note #006).
 * Default allineato a Personalizzazione → PROBLEM_RESOLUTION.
 */
export const DEFAULT_PROBLEM_RESOLUTIONS = [
  { code: "SITO_SBLOCCATO", label: "Site prepared / unblocked" },
  { code: "MATERIALE_OK", label: "Material delivered / available" },
  { code: "SQUADRA_SOSTITUITA", label: "Crew replaced" },
  { code: "CLIENTE_OK", label: "Customer confirmed the new date" },
  { code: "MEZZI_OK", label: "Lifting equipment sorted" },
  { code: "RIPIANIFICATO", label: "Replanned on a new date" },
  { code: "ALTRO", label: "Other" },
] as const;

export function problemResolutionLabel(code: string | null | undefined): string {
  if (!code) return "";
  return (
    DEFAULT_PROBLEM_RESOLUTIONS.find((r) => r.code === code)?.label ?? code
  );
}
