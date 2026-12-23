/**
 * Estrattore deterministico delle responsabilità per la mail cliente.
 * Non vive in React. Non usa AI/NLP. Non riscrive i valori persistiti.
 */
import { DEFAULT_CONFIG_CATALOGS } from "@/lib/domain/config-catalog";

/**
 * Italian labels inserted into Master Mail.
 * The Operational Sheet presentation maps are English; these fallbacks stay frozen.
 */
const ELECTRICAL_MAIL_FALLBACK = [
  { code: "LINEA_ALIMENTAZIONE", label: "Linea alimentazione elettrica e allaccio quadro portone" },
  { code: "LINEA_INTERBLOCCO", label: "Linea interblocco porte (canalizzazioni e cavi)" },
  { code: "SPOSTAMENTO_APPARATI", label: "Spostamento apparati elettrici interferenti" },
  { code: "PLC_BMS", label: "Collegamento PLC / BMS" },
  { code: "NESSUNA", label: "Nessuna / N/A" },
  { code: "ALTRO", label: "Altro..." },
] as const;

const CIVIL_MAIL_FALLBACK = [
  { code: "FOSSA_RAMPA", label: "Realizzazione fossa / rampa" },
  { code: "DEMOLIZIONE_MURO", label: "Demolizione muro" },
  { code: "DEMOLIZIONE_CORDOLI", label: "Demolizione cordoli / elementi interferenti" },
  { code: "PARETE_MURATURA", label: "Realizzazione parete in muratura" },
  { code: "PARETE_CARTONGESSO", label: "Realizzazione parete cartongesso rinforzata" },
  { code: "RIPRISTINO_PARETE", label: "Ripristino e rasatura pareti" },
  { code: "FORI_CAROTAGGI", label: "Fori / carotaggi passaggio cavi" },
  { code: "PAVIMENTAZIONE", label: "Realizzazione pavimentazione" },
  { code: "STRUTTURA_ACCIAIO", label: "Struttura acciaio / baraccatura sostegno portone" },
  { code: "ADEGUAMENTO_VANO", label: "Adeguamento vano con rinforzi" },
  { code: "CONTROTELAIO", label: "Posa controtelaio" },
  { code: "SIGILLATURE", label: "Sigillature" },
  { code: "NESSUNA", label: "Nessuna / N/A" },
  { code: "ALTRO", label: "Altro..." },
] as const;

const LIFT_TYPE_MAIL_FALLBACK = [
  { code: "PLE", label: "PLE" },
  { code: "MULETTO_RUOTE_BIANCHE", label: "Muletto ruote bianche" },
  { code: "MANITOU", label: "Manitou" },
  { code: "PIATTAFORMA_ARTICOLATA", label: "Piattaforma articolata" },
  { code: "MEZZO_SPECIALE", label: "Mezzo speciale" },
  { code: "ALTRO", label: "Altro..." },
] as const;
import type {
  CatalogLabelMaps,
  CustomerFacingBucket,
  CustomerMailMilestone,
  CustomerMailSnapshot,
  ExtractedResponsibility,
  ResponsibilityCategory,
} from "./types";

export type ExtractedResponsibilities = {
  customerPreparations: ExtractedResponsibility[];
  additionalCustomerResponsibilities: ExtractedResponsibility[];
  companyResponsibilities: ExtractedResponsibility[];
  unresolvedResponsibilities: ExtractedResponsibility[];
  warnings: string[];
};

const ELECTRICAL_ALIASES: Record<string, string> = {
  LINEA_ALIMENTAZIONE: "LINEA_ALIMENTAZIONE_QUADRO",
  PLC_BMS: "IMPIANTI_INTERFACCIA",
};

const CIVIL_ALIASES: Record<string, string> = {
  FORI_CAROTAGGI: "FORI_CAVI",
  CONTROTELAIO: "POSA_CONTROTELAIO",
};

const OMIT_CODES = new Set([
  "NESSUNA",
  "NON_APPLICABILE",
  "N_A",
  "NON_RICHIESTO",
  "NON_RICHIESTI",
]);

export const PREDISPOSIZIONI_HEADING =
  "PREDISPOSIZIONI A VOSTRO CARICO NECESSARIE PER L'INSTALLAZIONE";

export const ADDITIONAL_CUSTOMER_HEADING = "ULTERIORI ATTIVITÀ A VOSTRO CARICO";

export const PREDISPOSIZIONI_INTRO_INSTALLATION =
  "Come definito in fase di rilievo/definizione tecnica, per consentire l'esecuzione dell'installazione risultano previste le seguenti predisposizioni a Vostro carico:";

export const PREDISPOSIZIONI_INTRO_PREPLANNING =
  "In vista della futura installazione, come definito in fase di rilievo/definizione tecnica, risultano previste le seguenti predisposizioni a Vostro carico:";

const FORBIDDEN_COMPLETION_CLAIMS = [
  /non avete ancora eseguito/i,
  /non avete ancora /i,
  /\bmanca\b/i,
  /non completat/i,
  /ancora da realizzare/i,
  /dovete ancora fare/i,
  /installazione confermata/i,
];

function catalogMap(
  category: "ELECTRICAL_WORK" | "CIVIL_WORK" | "LIFT_EQUIPMENT",
  fallback: readonly { code: string; label: string }[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const item of fallback) out[item.code] = item.label;
  const runtime = DEFAULT_CONFIG_CATALOGS.find((c) => c.category === category);
  for (const item of runtime?.items ?? []) out[item.code] = item.label;
  return out;
}

export function defaultCatalogLabelMaps(): Required<CatalogLabelMaps> {
  return {
    electrical: catalogMap("ELECTRICAL_WORK", ELECTRICAL_MAIL_FALLBACK),
    civil: catalogMap("CIVIL_WORK", CIVIL_MAIL_FALLBACK),
    liftTypes: catalogMap("LIFT_EQUIPMENT", LIFT_TYPE_MAIL_FALLBACK),
  };
}

function mergeLabels(
  base: Record<string, string>,
  overlay?: Record<string, string>,
): Record<string, string> {
  if (!overlay) return base;
  return { ...base, ...overlay };
}

function meaningfulText(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function looksLikeCode(value: string): boolean {
  return /^[A-Z][A-Z0-9_]{2,}$/.test(value.trim());
}

export function mapStoredResponsibilityToBucket(
  raw: string | null | undefined,
): CustomerFacingBucket {
  const v = (raw ?? "").trim();
  if (!v) return "OMIT";
  if (
    v === "AZIENDA" ||
    v === "A_CURA_AZIENDA" ||
    v === "INSTALLATORE" ||
    v === "A_CURA_INSTALLATORE"
  ) {
    return "COMPANY";
  }
  if (v === "CLIENTE" || v === "A_CURA_CLIENTE") return "CUSTOMER";
  if (OMIT_CODES.has(v)) return "OMIT";
  if (v === "DA_DEFINIRE" || v === "TERZO") return "UNRESOLVED";
  return "UNRESOLVED";
}

function item(
  partial: Omit<ExtractedResponsibility, "completionStatus"> & {
    completionStatus?: ExtractedResponsibility["completionStatus"];
  },
): ExtractedResponsibility {
  const inferred: ExtractedResponsibility["completionStatus"] =
    partial.bucket === "CUSTOMER" &&
    (partial.category === "ELECTRICAL_PREPARATION" ||
      partial.category === "CIVIL_PREPARATION")
      ? "REQUIRED_UNKNOWN"
      : partial.bucket === "OMIT"
        ? "OMITTED"
        : "UNKNOWN";
  const { completionStatus, ...rest } = partial;
  return {
    ...rest,
    completionStatus: completionStatus ?? inferred,
  };
}

function dedupeKey(row: ExtractedResponsibility): string {
  return [
    row.category,
    row.sourceCode,
    row.label.trim().toLowerCase(),
    row.detail?.trim().toLowerCase() ?? "",
    row.bucket,
  ].join("|");
}

function pushUnique(
  list: ExtractedResponsibility[],
  seen: Set<string>,
  row: ExtractedResponsibility,
) {
  const key = dedupeKey(row);
  if (seen.has(key)) return;
  seen.add(key);
  list.push(row);
}

function resolvePrepLabel(
  code: string,
  aliases: Record<string, string>,
  labels: Record<string, string>,
): { canonical: string; label: string | null } {
  const canonical = aliases[code] ?? code;
  const label = labels[code] ?? labels[canonical] ?? null;
  return { canonical, label };
}

function extractPreparations(args: {
  codes: string[];
  otherText: string;
  aliases: Record<string, string>;
  labels: Record<string, string>;
  category: Extract<
    ResponsibilityCategory,
    "ELECTRICAL_PREPARATION" | "CIVIL_PREPARATION"
  >;
  kindLabel: string;
}): {
  customer: ExtractedResponsibility[];
  unresolved: ExtractedResponsibility[];
  warnings: string[];
} {
  const customer: ExtractedResponsibility[] = [];
  const unresolved: ExtractedResponsibility[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();
  const otherText = meaningfulText(args.otherText);

  for (const raw of args.codes) {
    const code = (raw ?? "").trim();
    if (!code) continue;
    if (OMIT_CODES.has(code)) continue;

    if (code === "DA_VERIFICARE") {
      const row = item({
        category: args.category,
        sourceCode: code,
        label: args.labels[code] ?? "Da verificare",
        storedResponsibility: null,
        bucket: "UNRESOLVED",
        completionStatus: "UNKNOWN",
      });
      pushUnique(unresolved, seen, row);
      warnings.push(
        `${args.kindLabel}: the "To be checked" item must be clarified before the communication. It was not inserted as a customer obligation.`,
      );
      continue;
    }

    if (code === "ALTRO") {
      if (!otherText) {
        warnings.push(
          `${args.kindLabel}: "Other" has no text. It was not inserted in the customer mail.`,
        );
        continue;
      }
      const row = item({
        category: args.category,
        sourceCode: code,
        label: otherText,
        storedResponsibility: "CLIENTE",
        bucket: "CUSTOMER",
        detail: otherText,
      });
      pushUnique(customer, seen, row);
      continue;
    }

    const resolved = resolvePrepLabel(code, args.aliases, args.labels);
    if (!resolved.label || looksLikeCode(resolved.label)) {
      const row = item({
        category: args.category,
        sourceCode: code,
        label: resolved.label ?? code,
        storedResponsibility: null,
        bucket: "UNRESOLVED",
        completionStatus: "UNKNOWN",
      });
      pushUnique(unresolved, seen, row);
      warnings.push(
        `${args.kindLabel}: unrecognised value (${code}). It was not inserted in the customer mail.`,
      );
      continue;
    }

    const row = item({
      category: args.category,
      sourceCode: code,
      label: resolved.label,
      storedResponsibility: "CLIENTE",
      bucket: "CUSTOMER",
    });
    pushUnique(customer, seen, row);
  }

  return { customer, unresolved, warnings };
}

function liftLabel(
  snapshot: CustomerMailSnapshot,
  labels: Record<string, string>,
): { label: string; warnings: string[] } {
  const warnings: string[] = [];
  const types = snapshot.liftingTypes
    .map((code) => code.trim())
    .filter(Boolean)
    .filter((code) => code !== "ALTRO" && !OMIT_CODES.has(code));
  const named: string[] = [];
  for (const code of types) {
    const label = labels[code];
    if (!label || looksLikeCode(label)) {
      warnings.push(
        `Unrecognised lifting equipment (${code}): omitted from the customer mail.`,
      );
      continue;
    }
    named.push(label);
  }
  const other = meaningfulText(snapshot.liftingOtherText);
  if (snapshot.liftingTypes.includes("ALTRO") && other) named.push(other);
  const label =
    named.length > 0
      ? `Mezzi di sollevamento (${named.join(", ")})`
      : "Mezzi di sollevamento";
  return { label, warnings };
}

export function extractCustomerResponsibilities(
  snapshot: CustomerMailSnapshot,
): ExtractedResponsibilities {
  const defaults = defaultCatalogLabelMaps();
  const electricalLabels = mergeLabels(
    defaults.electrical,
    snapshot.catalogLabels?.electrical,
  );
  const civilLabels = mergeLabels(defaults.civil, snapshot.catalogLabels?.civil);
  const liftLabels = mergeLabels(
    defaults.liftTypes,
    snapshot.catalogLabels?.liftTypes,
  );

  const customerPreparations: ExtractedResponsibility[] = [];
  const additionalCustomerResponsibilities: ExtractedResponsibility[] = [];
  const companyResponsibilities: ExtractedResponsibility[] = [];
  const unresolvedResponsibilities: ExtractedResponsibility[] = [];
  const warnings: string[] = [];
  const seenPrep = new Set<string>();
  const seenAdditional = new Set<string>();
  const seenCompany = new Set<string>();
  const seenUnresolved = new Set<string>();

  const electrical = extractPreparations({
    codes: snapshot.electricalPreparations,
    otherText: snapshot.electricalOtherText,
    aliases: ELECTRICAL_ALIASES,
    labels: electricalLabels,
    category: "ELECTRICAL_PREPARATION",
    kindLabel: "Electrical preparation",
  });
  for (const row of electrical.customer) {
    pushUnique(customerPreparations, seenPrep, row);
  }
  for (const row of electrical.unresolved) {
    pushUnique(unresolvedResponsibilities, seenUnresolved, row);
  }
  warnings.push(...electrical.warnings);

  const civil = extractPreparations({
    codes: snapshot.civilPreparations,
    otherText: snapshot.civilOtherText,
    aliases: CIVIL_ALIASES,
    labels: civilLabels,
    category: "CIVIL_PREPARATION",
    kindLabel: "Civil preparation",
  });
  for (const row of civil.customer) {
    pushUnique(customerPreparations, seenPrep, row);
  }
  for (const row of civil.unresolved) {
    pushUnique(unresolvedResponsibilities, seenUnresolved, row);
  }
  warnings.push(...civil.warnings);

  const otherWorks = meaningfulText(snapshot.otherWorksNote);
  if (otherWorks) {
    const row = item({
      category: "OTHER_WORKS",
      sourceCode: "OTHER_WORKS_NOTE",
      label: "Altre opere",
      storedResponsibility: null,
      bucket: "UNRESOLVED",
      detail: otherWorks,
      completionStatus: "UNKNOWN",
    });
    pushUnique(unresolvedResponsibilities, seenUnresolved, row);
    warnings.push(
      "Other works are present without a structured responsibility: they were not classified automatically and were not inserted in the customer mail.",
    );
  }

  const lift = snapshot.liftingResponsibility.trim();
  const liftBucket = mapStoredResponsibilityToBucket(lift);
  if (liftBucket !== "OMIT") {
    const labeled = liftLabel(snapshot, liftLabels);
    warnings.push(...labeled.warnings);
    const row = item({
      category: "LIFTING",
      sourceCode: lift || "LIFTING",
      label: labeled.label,
      storedResponsibility: lift || null,
      bucket: liftBucket,
    });
    if (liftBucket === "CUSTOMER") {
      pushUnique(additionalCustomerResponsibilities, seenAdditional, row);
    } else if (liftBucket === "COMPANY") {
      pushUnique(companyResponsibilities, seenCompany, row);
    } else {
      pushUnique(unresolvedResponsibilities, seenUnresolved, row);
      warnings.push(
        "Lifting: responsibility is not determined. It was not classified automatically.",
      );
    }
  }

  const unloading =
    snapshot.unloadingCode.trim() || snapshot.unloadingResponsibility.trim();
  const unloadBucket = mapStoredResponsibilityToBucket(unloading);
  if (unloadBucket !== "OMIT") {
    const row = item({
      category: "UNLOADING",
      sourceCode: unloading || "UNLOADING",
      label: "Scarico merce",
      storedResponsibility: unloading || null,
      bucket: unloadBucket,
    });
    if (unloadBucket === "CUSTOMER") {
      pushUnique(additionalCustomerResponsibilities, seenAdditional, row);
    } else if (unloadBucket === "COMPANY") {
      pushUnique(companyResponsibilities, seenCompany, row);
    } else {
      pushUnique(unresolvedResponsibilities, seenUnresolved, row);
      warnings.push(
        "Goods unloading: responsibility is not determined. It was not classified automatically.",
      );
    }
  }

  const delivery = snapshot.deliveryStatus.trim();
  if (delivery === "RITIRO_CLIENTE") {
    pushUnique(
      additionalCustomerResponsibilities,
      seenAdditional,
      item({
        category: "DELIVERY",
        sourceCode: delivery,
        label: "Ritiro materiale da parte del cliente",
        storedResponsibility: "CLIENTE",
        bucket: "CUSTOMER",
      }),
    );
  } else if (delivery && !OMIT_CODES.has(delivery)) {
    if (delivery === "DA_DEFINIRE" || delivery === "DA_CONSEGNARE") {
      pushUnique(
        unresolvedResponsibilities,
        seenUnresolved,
        item({
          category: "DELIVERY",
          sourceCode: delivery,
          label: "Consegna merce",
          storedResponsibility: delivery,
          bucket: "UNRESOLVED",
          completionStatus: "UNKNOWN",
        }),
      );
      warnings.push(
        "Goods delivery: the value cannot be classified automatically as a customer obligation.",
      );
    }
  }

  return {
    customerPreparations,
    additionalCustomerResponsibilities,
    companyResponsibilities,
    unresolvedResponsibilities,
    warnings: [...new Set(warnings)],
  };
}

export function humanResponsibilityLine(row: ExtractedResponsibility): string {
  const detail = meaningfulText(row.detail);
  if (detail && detail !== row.label) return `${row.label}: ${detail}`;
  return row.label;
}

export function companyActivitiesHeading(companyLabel: string): string {
  const label = meaningfulText(companyLabel) || "Azienda";
  return `ATTIVITÀ GESTITE DA ${label}`;
}

export function formatResponsibilitySections(args: {
  milestone: CustomerMailMilestone;
  extracted: ExtractedResponsibilities;
  companyLabel: string;
}): {
  text: string;
  preparations: string;
  additional: string;
  company: string;
} {
  if (args.milestone === "COMPLETION") {
    return { text: "", preparations: "", additional: "", company: "" };
  }
  const includeCompany = args.milestone !== "CUSTOMER_PROBLEM";
  const includeAdditional = args.milestone !== "CUSTOMER_PROBLEM";
  const includePreparations = args.milestone !== "CUSTOMER_PROBLEM";

  const prepLines = includePreparations
    ? args.extracted.customerPreparations.map(humanResponsibilityLine)
    : [];
  const additionalLines = includeAdditional
    ? args.extracted.additionalCustomerResponsibilities.map(
        humanResponsibilityLine,
      )
    : [];
  const companyLines = includeCompany
    ? args.extracted.companyResponsibilities.map(humanResponsibilityLine)
    : [];

  const intro =
    args.milestone === "PREPLANNING"
      ? PREDISPOSIZIONI_INTRO_PREPLANNING
      : PREDISPOSIZIONI_INTRO_INSTALLATION;

  const preparations =
    prepLines.length > 0
      ? [PREDISPOSIZIONI_HEADING, intro, ...prepLines.map((line) => `- ${line}`)].join(
          "\n",
        )
      : "";
  const additional =
    additionalLines.length > 0
      ? [
          ADDITIONAL_CUSTOMER_HEADING,
          ...additionalLines.map((line) => `- ${line}`),
        ].join("\n")
      : "";
  const company =
    companyLines.length > 0
      ? [
          companyActivitiesHeading(args.companyLabel),
          ...companyLines.map((line) => `- ${line}`),
        ].join("\n")
      : "";

  const text = [preparations, additional, company]
    .filter((block) => block.trim())
    .join("\n\n");

  return { text, preparations, additional, company };
}

export function customerBodyHasForbiddenClaims(text: string): boolean {
  return FORBIDDEN_COMPLETION_CLAIMS.some((re) => re.test(text));
}

export function customerBodyLeaksTechnicalToken(text: string): boolean {
  if (/\{\{\s*[A-Z][A-Z0-9_]*\s*\}\}/.test(text)) return true;
  if (/\bundefined\b|\bnull\b/i.test(text)) return true;
  return false;
}
