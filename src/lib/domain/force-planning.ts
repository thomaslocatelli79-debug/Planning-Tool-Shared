/**
 * FORZA PLANNING — azione eccezionale, non uno stato operativo.
 *
 * Internamente riusa i campi storici greenLight / greenLightForced per
 * compatibilità dei dati. Non è esposta come "Green Light" nella UX.
 *
 * NON può bypassare conflitti fisici di capacità (occupato, ferie,
 * indisponibilità, squadra disattivata, capacity block). L'unico overlap
 * ammesso resta MERGE/UNISCI con autorizzazione esplicita.
 */
import { can } from "./permissions";
import type { Role } from "./enums";
import type { Check } from "./conflicts";
import type { MissingAction } from "./greenlight";
import { OVERRIDE_REASON_MIN_LENGTH } from "./override";

export const FORCE_PLANNING_SETTING_KEY = "ABILITA_FORZA_PLANNING";

/** Codici che rappresentano conflitti reali di capacità: mai bypassabili. */
export const PHYSICAL_CAPACITY_CODES = [
  "SQUADRA_ASSENTE",
  "SQUADRA_DISATTIVATA",
  "DURATA_ASSENTE",
  "PERIODO_NON_VALIDO",
  "DOPPIA_ASSEGNAZIONE",
  "SOVRAPPOSIZIONE_PARZIALE",
  "SQUADRA_NON_DISPONIBILE",
] as const;

export type PhysicalCapacityCode = (typeof PHYSICAL_CAPACITY_CODES)[number];

export function isPhysicalCapacityCode(code: string): boolean {
  return (PHYSICAL_CAPACITY_CODES as readonly string[]).includes(code);
}

export function physicalCapacityChecks(checks: Check[]): Check[] {
  return checks.filter(
    (check) => check.severity === "BLOCCO" && isPhysicalCapacityCode(check.code),
  );
}

export function bypassableForcePlanningWarnings(params: {
  checks: Check[];
  missing: MissingAction[];
}): string[] {
  const fromChecks = params.checks
    .filter((check) => !isPhysicalCapacityCode(check.code))
    .filter((check) => check.severity === "BLOCCO" || check.severity === "RISCHIO" || check.severity === "AVVISO")
    .map((check) => check.title);
  const fromMissing = params.missing.map((item) => item.label);
  return [...new Set([...fromChecks, ...fromMissing])];
}

export function canConfigureForcePlanning(role: Role): boolean {
  return can(role, "force_planning.configura");
}

export function canExecuteForcePlanning(role: Role): boolean {
  return can(role, "force_planning.esegui");
}

export type ForcePlanningDecision =
  | { allowed: true }
  | { allowed: false; reason: string; code: string };

export function decideForcePlanning(params: {
  role: Role;
  enabled: boolean;
  reason: string | null | undefined;
  physicalBlocks: Check[];
}): ForcePlanningDecision {
  if (!params.enabled) {
    return {
      allowed: false,
      code: "FORZA_PLANNING_DISABILITATO",
      reason: "Force Planning is disabled. Only an Administrator or Operations Manager can enable it in Settings.",
    };
  }
  if (!canExecuteForcePlanning(params.role)) {
    return {
      allowed: false,
      code: "FORBIDDEN",
      reason: "Your role cannot use Force Planning.",
    };
  }
  if (params.physicalBlocks.length > 0) {
    const list = params.physicalBlocks
      .map((check) => `- ${check.title}: ${check.detail}`)
      .join("\n");
    return {
      allowed: false,
      code: "CONFLITTO_CAPACITA",
      reason: `Force Planning cannot bypass a real capacity conflict.\n${list}`,
    };
  }
  const reason = params.reason?.trim() ?? "";
  if (reason.length < OVERRIDE_REASON_MIN_LENGTH) {
    return {
      allowed: false,
      code: "MOTIVAZIONE_MANCANTE",
      reason: `A reason is required (at least ${OVERRIDE_REASON_MIN_LENGTH} characters).`,
    };
  }
  return { allowed: true };
}
