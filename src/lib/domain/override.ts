/**
 * Regola di override dei blocchi.
 *
 * Un BLOCCO impedisce la conferma ordinaria. Solo chi ha il permesso
 * "override.conflitti" (Responsabile Operations e Amministratore) puo'
 * procedere su blocchi NON fisici, e soltanto indicando una motivazione.
 * I conflitti reali di capacita' non sono overrideabili: serve UNISCI
 * oppure cambiare data/squadra.
 */
import type { Check } from "./conflicts";
import { can } from "./permissions";
import type { Role } from "./enums";
import { isPhysicalCapacityCode } from "./force-planning";

/** Lunghezza minima della motivazione: evita motivazioni tipo "ok". */
export const OVERRIDE_REASON_MIN_LENGTH = 10;

export type OverrideDecision =
  | { outcome: "NESSUN_BLOCCO"; overridden: false }
  | { outcome: "CONSENTITO"; overridden: true; reason: string; blockedCodes: string[] }
  | {
      outcome: "NEGATO_PERMESSO" | "MOTIVAZIONE_MANCANTE";
      overridden: false;
      message: string;
      blockedCodes: string[];
    };

function describe(blocking: Check[]): string {
  return blocking.map((check) => `- ${check.title}: ${check.detail}`).join("\n");
}

export function evaluateOverride(params: {
  checks: Check[];
  role: Role;
  reason: string | null | undefined;
}): OverrideDecision {
  const blocking = params.checks.filter((check) => check.severity === "BLOCCO");
  if (blocking.length === 0) return { outcome: "NESSUN_BLOCCO", overridden: false };

  const physical = blocking.filter((check) => isPhysicalCapacityCode(check.code));
  const bypassable = blocking.filter((check) => !isPhysicalCapacityCode(check.code));
  const blockedCodes = blocking.map((check) => check.code);

  if (physical.length > 0) {
    return {
      outcome: "NEGATO_PERMESSO",
      overridden: false,
      blockedCodes,
      message: `A real capacity conflict cannot be overridden. Use Merge only for two projects on the same day, or change the date or crew.\n${describe(physical)}`,
    };
  }

  const list = describe(bypassable.length > 0 ? bypassable : blocking);

  if (!can(params.role, "override.conflitti")) {
    return {
      outcome: "NEGATO_PERMESSO",
      overridden: false,
      blockedCodes,
      message: `Cannot confirm: there are ${blocking.length} blocks to resolve.\n${list}`,
    };
  }

  const reason = params.reason?.trim() ?? "";
  if (reason.length < OVERRIDE_REASON_MIN_LENGTH) {
    return {
      outcome: "MOTIVAZIONE_MANCANTE",
      overridden: false,
      blockedCodes,
      message: `There are ${blocking.length} blocks. Continuing requires a reason of at least ${OVERRIDE_REASON_MIN_LENGTH} characters.\n${list}`,
    };
  }

  return { outcome: "CONSENTITO", overridden: true, reason, blockedCodes };
}
