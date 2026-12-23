/**
 * Readiness rapida operativa — allineata ai cataloghi Personalizzazione
 * (DEFAULT_CONFIG_CATALOGS). Codici legacy restano accettati in lettura.
 */

import { DEFAULT_CONFIG_CATALOGS } from "./config-catalog";
import { asStringArray, uniqueJsonStringArray } from "@/lib/utils/json-array";

function catalogCodes(category: string): string[] {
  const catalog = DEFAULT_CONFIG_CATALOGS.find((c) => c.category === category);
  return (catalog?.items ?? []).map((i) => i.code);
}

function catalogLabels(category: string): Record<string, string> {
  const catalog = DEFAULT_CONFIG_CATALOGS.find((c) => c.category === category);
  const out: Record<string, string> = {};
  for (const item of catalog?.items ?? []) out[item.code] = item.label;
  return out;
}

/** Accesso sito (audit): Non verificato / Da verificare / Approvato / N/A */
export const ACCESS_HS_OPTIONS = [
  "NON_VERIFICATO",
  "DA_VERIFICARE",
  "APPROVATO",
  "NON_APPLICABILE",
  // legacy (lettura/migrazione)
  "DOCUMENTAZIONE_RICHIESTA",
  "IN_ATTESA_APPROVAZIONE",
  "ACCESSO_HS_CONFERMATI",
] as const;
export type AccessHsStatus = (typeof ACCESS_HS_OPTIONS)[number];

export const ACCESS_HS_LABELS: Record<string, string> = {
  ...catalogLabels("ACCESS_STATUS"),
  DOCUMENTAZIONE_RICHIESTA: "Documentazione richiesta (legacy)",
  IN_ATTESA_APPROVAZIONE: "In attesa approvazione (legacy)",
  ACCESSO_HS_CONFERMATI: "Accesso e H&S confermati (legacy)",
};

/** Opzioni UI Accesso (senza legacy). */
export const ACCESS_HS_UI_OPTIONS = [
  "NON_VERIFICATO",
  "DA_VERIFICARE",
  "APPROVATO",
  "NON_APPLICABILE",
] as const;

export const ELECTRICAL_OPTIONS = catalogCodes("ELECTRICAL_WORK") as [
  string,
  ...string[],
];
export type ElectricalPreparation = string;

export const ELECTRICAL_LABELS: Record<string, string> =
  catalogLabels("ELECTRICAL_WORK");

export const CIVIL_OPTIONS = catalogCodes("CIVIL_WORK") as [string, ...string[]];
export type CivilPreparation = string;

export const CIVIL_LABELS: Record<string, string> = catalogLabels("CIVIL_WORK");

/** Responsabilità (mezzi / scarico) — allineata a LIFT_RESPONSIBILITY + alias legacy. */
export const PARTY_RESPONSIBILITY_OPTIONS = [
  "AZIENDA",
  "CLIENTE",
  "INSTALLATORE",
  "NON_RICHIESTI",
  "DA_DEFINIRE",
  // legacy
  "A_CURA_AZIENDA",
  "A_CURA_CLIENTE",
  "A_CURA_INSTALLATORE",
] as const;
export type PartyResponsibility = (typeof PARTY_RESPONSIBILITY_OPTIONS)[number];

export const PARTY_RESPONSIBILITY_LABELS: Record<string, string> = {
  ...catalogLabels("LIFT_RESPONSIBILITY"),
  A_CURA_AZIENDA: "A cura Azienda (legacy)",
  A_CURA_CLIENTE: "A cura Cliente (legacy)",
  A_CURA_INSTALLATORE: "A cura Installatore (legacy)",
};

export const PARTY_RESPONSIBILITY_UI_OPTIONS = [
  "AZIENDA",
  "CLIENTE",
  "INSTALLATORE",
  "NON_RICHIESTI",
  "DA_DEFINIRE",
] as const;

export const LIFT_TYPE_OPTIONS = catalogCodes("LIFT_EQUIPMENT") as [
  string,
  ...string[],
];
export type SimplifiedLiftType = string;

export const LIFT_TYPE_LABELS: Record<string, string> =
  catalogLabels("LIFT_EQUIPMENT");

export const MATERIAL_STATUS_OPTIONS = [
  "IN_SITO",
  "IN_CONSEGNA",
  "DA_CONSEGNARE",
  "DA_VERIFICARE",
  "NON_APPLICABILE",
] as const;
export type MaterialStatus = (typeof MATERIAL_STATUS_OPTIONS)[number];

export const MATERIAL_STATUS_LABELS: Record<MaterialStatus, string> = {
  IN_SITO: "In sito",
  IN_CONSEGNA: "In consegna",
  DA_CONSEGNARE: "Da consegnare",
  DA_VERIFICARE: "Da verificare",
  NON_APPLICABILE: "Non applicabile",
};

export const SIMPLIFIED_READINESS_RESULTS = [
  "READY",
  "TO_VERIFY",
  "BLOCKED",
] as const;
export type SimplifiedReadinessResult =
  (typeof SIMPLIFIED_READINESS_RESULTS)[number];

export const SIMPLIFIED_READINESS_RESULT_LABELS: Record<
  SimplifiedReadinessResult,
  string
> = {
  READY: "Ready",
  TO_VERIFY: "Da verificare",
  BLOCKED: "Bloccato",
};

export type SimplifiedReadinessInput = {
  accessHs: AccessHsStatus | string;
  electrical: ElectricalPreparation[];
  civil: CivilPreparation[];
  otherWorksNote?: string | null;
  liftingResponsibility: PartyResponsibility | string;
  liftingTypes: SimplifiedLiftType[];
  unloadingResponsibility: PartyResponsibility | string;
  materialStatus: MaterialStatus | string;
};

function isAccessApproved(accessHs: string): boolean {
  return (
    accessHs === "APPROVATO" ||
    accessHs === "ACCESSO_HS_CONFERMATI" ||
    accessHs === "NON_APPLICABILE"
  );
}

function isAccessBlocked(accessHs: string): boolean {
  return (
    accessHs === "DOCUMENTAZIONE_RICHIESTA" ||
    accessHs === "IN_ATTESA_APPROVAZIONE"
  );
}

function normalizeParty(value: string): string {
  if (value === "A_CURA_AZIENDA") return "AZIENDA";
  if (value === "A_CURA_CLIENTE") return "CLIENTE";
  if (value === "A_CURA_INSTALLATORE") return "INSTALLATORE";
  return value;
}

export function computeSimplifiedReadiness(
  input: SimplifiedReadinessInput,
): SimplifiedReadinessResult {
  if (isAccessBlocked(input.accessHs)) return "BLOCKED";

  const liftingResp = normalizeParty(input.liftingResponsibility);
  const unloadingResp = normalizeParty(input.unloadingResponsibility);

  const liftingNeeded =
    liftingResp !== "NON_RICHIESTI" && liftingResp !== "DA_DEFINIRE";

  const undefinedCritical =
    input.accessHs === "NON_VERIFICATO" ||
    input.accessHs === "DA_VERIFICARE" ||
    liftingResp === "DA_DEFINIRE" ||
    unloadingResp === "DA_DEFINIRE" ||
    input.materialStatus === "DA_VERIFICARE" ||
    input.electrical.length === 0 ||
    input.electrical.every((x) => x === "DA_VERIFICARE") ||
    input.civil.length === 0 ||
    input.civil.every((x) => x === "DA_VERIFICARE");

  if (
    isAccessApproved(input.accessHs) &&
    liftingResp !== "DA_DEFINIRE" &&
    unloadingResp !== "DA_DEFINIRE" &&
    input.materialStatus !== "DA_VERIFICARE" &&
    input.materialStatus !== "DA_CONSEGNARE" &&
    !input.electrical.includes("DA_VERIFICARE") &&
    !input.civil.includes("DA_VERIFICARE") &&
    (input.electrical.length > 0 || input.civil.length > 0)
  ) {
    if (liftingNeeded && input.liftingTypes.length === 0) {
      return "TO_VERIFY";
    }
    return "READY";
  }

  if (undefinedCritical) return "TO_VERIFY";
  return "TO_VERIFY";
}

export function liftingEquipmentRequired(
  responsibility: PartyResponsibility | string,
): boolean {
  const normalized = normalizeParty(responsibility);
  return (
    normalized === "AZIENDA" ||
    normalized === "CLIENTE" ||
    normalized === "INSTALLATORE"
  );
}

export function parseJsonStringArray(raw: unknown): string[] {
  return asStringArray(raw);
}

export function toJsonStringArray(values: string[]): string[] {
  return uniqueJsonStringArray(values);
}

/** Mapping semplificato → item checklist dettagliata (codici readiness.ts). */
export const SIMPLIFIED_TO_DETAILED_CODES: Record<string, string[]> = {
  access: ["ACCESSO_AUTORIZZATO", "HSE_DOCUMENTI", "ACCREDITAMENTO"],
  electrical: ["ENERGIA_ELETTRICA"],
  civil: ["OPERE_EDILI", "STRUTTURE", "AREA_LIBERA"],
  material: ["MATERIALE_PRONTO", "MATERIALE_IN_SITO"],
  lifting: ["MEZZI_SOLLEVAMENTO"],
  customer: ["CLIENTE_CONTATTATO", "DATA_CONCORDATA"],
};

export function detailedStateFromSimplified(
  result: SimplifiedReadinessResult,
  aspect: "ok" | "pending" | "blocked",
): "VERDE" | "GIALLO" | "ROSSO" | "GRIGIO" {
  if (aspect === "blocked" || result === "BLOCKED") return "ROSSO";
  if (aspect === "ok" && result === "READY") return "VERDE";
  if (aspect === "ok") return "VERDE";
  return "GIALLO";
}
