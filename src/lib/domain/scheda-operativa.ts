/**
 * Scheda operativa v4.2 — cluster obbligatori per completare la commessa.
 */

import { asStringArray } from "@/lib/utils/json-array";

export const SITE_ACCESS_OPTIONS = [
  {
    code: "AZIENDA_TECNICI_ACCREDITATI",
    label: "Company and accredited technicians",
  },
  {
    code: "PORTALE_HS_CONFORME",
    label: "H&S portal completed and compliant",
  },
  {
    code: "ACCESSO_IN_ATTESA",
    label: "Site access awaiting confirmation",
  },
  { code: "N_A", label: "N/A" },
] as const;

export const HS_DOCS_OPTIONS = [
  { code: "DOC_DA_INVIARE", label: "Documents to send" },
  { code: "DOC_INVIATA", label: "Documents sent" },
  { code: "DOC_APPROVATA", label: "Documents approved" },
  { code: "DOC_RESPINTA", label: "Documents rejected" },
  { code: "N_A", label: "N/A" },
] as const;

export const ELECTRICAL_OPTIONS = [
  { code: "LINEA_ALIMENTAZIONE", label: "Electrical supply line and door-panel connection" },
  { code: "LINEA_INTERBLOCCO", label: "Door interlock line (containment and cabling)" },
  { code: "SPOSTAMENTO_APPARATI", label: "Relocation of interfering electrical equipment" },
  { code: "PLC_BMS", label: "PLC / BMS connection" },
  { code: "NESSUNA", label: "None / N/A" },
  { code: "ALTRO", label: "Other..." },
] as const;

export const CIVIL_OPTIONS = [
  { code: "FOSSA_RAMPA", label: "Pit / ramp construction" },
  { code: "DEMOLIZIONE_MURO", label: "Wall demolition" },
  { code: "DEMOLIZIONE_CORDOLI", label: "Demolition of kerbs / interfering elements" },
  { code: "PARETE_MURATURA", label: "Masonry wall" },
  { code: "PARETE_CARTONGESSO", label: "Reinforced plasterboard wall" },
  { code: "RIPRISTINO_PARETE", label: "Wall repair and skimming" },
  { code: "FORI_CAROTAGGI", label: "Holes / core drilling for cables" },
  { code: "PAVIMENTAZIONE", label: "Flooring" },
  { code: "STRUTTURA_ACCIAIO", label: "Steel structure / door support framing" },
  { code: "ADEGUAMENTO_VANO", label: "Opening adaptation with reinforcements" },
  { code: "CONTROTELAIO", label: "Subframe installation" },
  { code: "SIGILLATURE", label: "Sealing" },
  { code: "NESSUNA", label: "None / N/A" },
  { code: "ALTRO", label: "Other..." },
] as const;

export const DELIVERY_OPTIONS = [
  { code: "GIA_CONSEGNATO", label: "Material already delivered" },
  { code: "GIORNO_POSA", label: "Delivery on installation day" },
  { code: "DA_CONSEGNARE", label: "Material to be delivered" },
  { code: "RITIRO_CLIENTE", label: "Collected by the customer" },
] as const;

/**
 * Delivery codes that complete logistics.
 * "Materiale da consegnare" is an unresolved condition — never OK by itself.
 */
export const COMPLETED_DELIVERY_CODES = [
  "GIA_CONSEGNATO",
  "GIA_EFFETTUATA",
  "GIORNO_POSA",
  "RITIRO_CLIENTE",
  "NON_APPLICABILE",
] as const;

export const UNLOADING_OPTIONS = [
  { code: "CLIENTE", label: "Unloading by the customer" },
  { code: "AZIENDA", label: "Unloading by our company" },
  { code: "INSTALLATORE", label: "Unloading by the installer" },
] as const;

export const LIFT_RESP_OPTIONS = [
  { code: "CLIENTE", label: "Customer" },
  { code: "AZIENDA", label: "Company" },
  { code: "INSTALLATORE", label: "Installer" },
  { code: "NON_RICHIESTO", label: "Not required" },
] as const;

export const LIFT_ON_SITE_OPTIONS = [
  { code: "DA_VERIFICARE", label: "To verify" },
  { code: "CONFERMATO", label: "Confirmed / delivered on site" },
] as const;

/** Fallback se i cataloghi runtime non sono ancora caricati. */
export const LIFT_TYPE_OPTIONS = [
  { code: "PLE", label: "MEWP" },
  { code: "MULETTO_RUOTE_BIANCHE", label: "Forklift with white tyres" },
  { code: "MANITOU", label: "Telehandler" },
  { code: "PIATTAFORMA_ARTICOLATA", label: "Articulated platform" },
  { code: "MEZZO_SPECIALE", label: "Special equipment" },
  { code: "ALTRO", label: "Other..." },
] as const;

export function isCompanyLiftResponsibility(value: string | null | undefined): boolean {
  const v = (value ?? "").trim();
  return v === "AZIENDA" || v === "A_CURA_AZIENDA";
}

export function isLiftNotRequired(value: string | null | undefined): boolean {
  const v = (value ?? "").trim();
  return v === "NON_RICHIESTO" || v === "NON_RICHIESTI";
}

export function isLiftOnSiteConfirmed(status: string | null | undefined): boolean {
  const v = (status ?? "").trim();
  return v === "CONFERMATO" || v === "CONSEGNATI" || v === "DISPONIBILI";
}

export const TECHNICAL_DEFINITION_OPTIONS = [
  { code: "RILIEVO_COMMERCIALE", label: "Commercial survey" },
  { code: "RILIEVO_PM", label: "PM survey" },
  { code: "PROGETTATO_DISEGNO", label: "Designed from drawing" },
  { code: "MISURE_CLIENTE", label: "Measurements from the customer" },
  { code: "N_A", label: "N/A" },
] as const;

export const ACTIVITY_OPTIONS = [
  { code: "INSTALLAZIONE", label: "Installation" },
  { code: "SMONTAGGIO", label: "Dismantling" },
  { code: "SMALTIMENTO", label: "Disposal" },
  { code: "COLLAUDO", label: "Commissioning" },
  { code: "ALTRO", label: "Other" },
] as const;

export type SchedaOperativaInput = {
  siteAccess: string;
  hsDocs: string;
  electrical: string[];
  electricalOther?: string | null;
  civil: string[];
  civilOther?: string | null;
  otherWorks: string;
  otherWorksNa: boolean;
  delivery: string;
  unloading: string;
  liftResponsibility: string;
  liftTypes: string[];
  liftOther?: string | null;
  liftOnSiteStatus?: string | null;
};

export type SchedaGap = { code: string; label: string };
export type ClusterStatus = "ok" | "alert" | "missing";

const SITE_ACCESS_CODES = new Set<string>(SITE_ACCESS_OPTIONS.map((o) => o.code));
const HS_DOCS_CODES = new Set<string>(HS_DOCS_OPTIONS.map((o) => o.code));

/** Normalizza valori legacy verso i codici v4.2. */
export function normalizeSiteAccess(raw: string | null | undefined): string {
  const v = (raw ?? "").trim();
  if (!v) return "";
  if (SITE_ACCESS_CODES.has(v)) return v;
  switch (v) {
    case "APPROVATO":
    case "OK":
    case "ACCESSO_HS_CONFERMATI":
      return "AZIENDA_TECNICI_ACCREDITATI";
    case "NON_APPLICABILE":
      return "N_A";
    case "DA_VERIFICARE":
    case "NON_APPROVATO":
    case "NOT_OK":
    case "IN_ATTESA_APPROVAZIONE":
    case "NON_VERIFICATO":
    case "DOCUMENTAZIONE_RICHIESTA":
      return "ACCESSO_IN_ATTESA";
    default:
      return "";
  }
}

export function normalizeHsDocs(raw: string | null | undefined): string {
  const v = (raw ?? "").trim();
  if (!v) return "";
  if (HS_DOCS_CODES.has(v)) return v;
  switch (v) {
    case "OK":
    case "APPROVATO":
    case "NON_APPLICABILE":
      return v === "NON_APPLICABILE" ? "N_A" : "DOC_APPROVATA";
    case "DA_VERIFICARE":
    case "NOT_OK":
      return "DOC_DA_INVIARE";
    default:
      return "";
  }
}

/** Accesso in sito OK (verde) — escluso "in attesa conferma". */
export function isSiteAccessOk(code: string): boolean {
  return (
    code === "AZIENDA_TECNICI_ACCREDITATI" ||
    code === "PORTALE_HS_CONFORME" ||
    code === "N_A"
  );
}

export function isSiteAccessAlert(code: string): boolean {
  return code === "ACCESSO_IN_ATTESA";
}

/** Documentazione sicurezza OK solo con N/A o Documentazione approvata. */
export function isHsDocsOk(code: string): boolean {
  return code === "DOC_APPROVATA" || code === "N_A";
}

export function siteAccessClusterStatus(code: string): ClusterStatus {
  if (!code) return "missing";
  if (isSiteAccessOk(code)) return "ok";
  if (isSiteAccessAlert(code)) return "alert";
  return "missing";
}

export function hsDocsClusterStatus(code: string): ClusterStatus {
  if (!code) return "missing";
  if (isHsDocsOk(code)) return "ok";
  return "alert";
}

export function listSchedaOperativaGaps(input: SchedaOperativaInput): SchedaGap[] {
  const gaps: SchedaGap[] = [];
  if (!input.siteAccess) {
    gaps.push({ code: "ACCESS", label: "Site access" });
  } else if (isSiteAccessAlert(input.siteAccess)) {
    gaps.push({
      code: "ACCESS_WAIT",
      label: "Site access: awaiting confirmation",
    });
  } else if (!isSiteAccessOk(input.siteAccess)) {
    gaps.push({ code: "ACCESS", label: "Site access" });
  }

  if (!input.hsDocs) {
    gaps.push({ code: "HS", label: "Safety documentation" });
  } else if (!isHsDocsOk(input.hsDocs)) {
    gaps.push({
      code: "HS_WAIT",
      label: "Safety documentation not approved",
    });
  }

  if (!input.electrical.length) {
    gaps.push({ code: "ELEC", label: "Electrical preparations" });
  } else if (input.electrical.includes("ALTRO") && !input.electricalOther?.trim()) {
    gaps.push({ code: "ELEC_ALTRO", label: "Text for Other (electrical)" });
  }
  if (!input.civil.length) {
    gaps.push({ code: "CIVIL", label: "Civil preparations" });
  } else if (input.civil.includes("ALTRO") && !input.civilOther?.trim()) {
    gaps.push({ code: "CIVIL_ALTRO", label: "Text for Other (civil)" });
  }
  if (!input.otherWorksNa && !input.otherWorks.trim()) {
    gaps.push({ code: "OTHER", label: "Other works (or select None)" });
  }
  if (!input.delivery) {
    gaps.push({ code: "DELIVERY", label: "Material delivery" });
  } else if (!isDeliveryComplete(input.delivery)) {
    gaps.push({
      code: "DELIVERY_PENDING",
      label: "Material delivery: still to be defined (not only “to be delivered”)",
    });
  }
  if (!input.unloading) gaps.push({ code: "UNLOAD", label: "Material unloading" });
  if (!input.liftResponsibility) {
    gaps.push({ code: "LIFT_RESP", label: "Lifting equipment responsibility" });
  } else if (!isLiftNotRequired(input.liftResponsibility)) {
    if (!input.liftTypes.length) {
      gaps.push({ code: "LIFT_TYPE", label: "Lifting equipment type" });
    } else if (input.liftTypes.includes("ALTRO") && !input.liftOther?.trim()) {
      gaps.push({ code: "LIFT_ALTRO", label: "Text for Other (equipment)" });
    }
    if (
      isCompanyLiftResponsibility(input.liftResponsibility) &&
      !isLiftOnSiteConfirmed(input.liftOnSiteStatus)
    ) {
      gaps.push({
        code: "LIFT_ON_SITE",
        label: "Company lifting equipment not confirmed on site",
      });
    }
  }
  return gaps;
}

export function isSchedaOperativaComplete(input: SchedaOperativaInput): boolean {
  return listSchedaOperativaGaps(input).length === 0;
}

function parseJsonArray(raw: unknown): string[] {
  return asStringArray(raw);
}

const UNLOAD_CODES = new Set<string>(UNLOADING_OPTIONS.map((o) => o.code));
const COMPLETED_DELIVERY = new Set<string>(COMPLETED_DELIVERY_CODES);

/** Consegna operativa definita: non basta "Materiale da consegnare". */
export function isDeliveryComplete(code: string): boolean {
  return COMPLETED_DELIVERY.has(code);
}

/** Qualsiasi responsabilità di scarico esistente è sufficiente. */
export function isUnloadingComplete(code: string): boolean {
  return UNLOAD_CODES.has(code);
}

/** Logistica OK solo con consegna definita + scarico selezionato. */
export function isLogisticsOk(delivery: string, unloading: string): boolean {
  return isDeliveryComplete(delivery) && isUnloadingComplete(unloading);
}

export function logisticsClusterStatus(
  delivery: string,
  unloading: string,
): ClusterStatus {
  if (isLogisticsOk(delivery, unloading)) return "ok";
  if (delivery || unloading) return "alert";
  return "missing";
}

/** Legge i campi Project (v4.2) come input Scheda operativa. */
export function schedaInputFromProject(project: {
  hsSiteAccessStatus?: string | null;
  hsDocsStatus?: string | null;
  electricalPreparationsJson?: unknown;
  electricalOtherText?: string | null;
  civilPreparationsJson?: unknown;
  civilOtherText?: string | null;
  otherWorksNote?: string | null;
  deliveryStatus?: string | null;
  unloadingStatus?: string | null;
  liftingResponsibility?: string | null;
  liftingEquipmentTypesJson?: unknown;
  liftingOtherText?: string | null;
  liftingEquipmentOnSiteStatus?: string | null;
}): SchedaOperativaInput {
  const other = (project.otherWorksNote ?? "").trim();
  const otherNa = other === "Nessuna" || other === "N/A";
  const delivery = project.deliveryStatus ?? "";
  const unloading = project.unloadingStatus ?? "";
  const liftResp = project.liftingResponsibility ?? "";

  return {
    siteAccess: normalizeSiteAccess(project.hsSiteAccessStatus),
    hsDocs: normalizeHsDocs(project.hsDocsStatus),
    electrical: parseJsonArray(project.electricalPreparationsJson),
    electricalOther: project.electricalOtherText,
    civil: parseJsonArray(project.civilPreparationsJson),
    civilOther: project.civilOtherText,
    otherWorks: other,
    otherWorksNa: otherNa,
    delivery,
    unloading,
    liftResponsibility: liftResp,
    liftTypes: parseJsonArray(project.liftingEquipmentTypesJson),
    liftOther: project.liftingOtherText,
    liftOnSiteStatus: project.liftingEquipmentOnSiteStatus ?? "DA_VERIFICARE",
  };
}

/** Mappa accesso Scheda → campo legacy simplifiedAccessHsStatus (work card). */
export function mapAccessToSimplified(siteAccess: string): string {
  switch (siteAccess) {
    case "AZIENDA_TECNICI_ACCREDITATI":
    case "PORTALE_HS_CONFORME":
    case "APPROVATO":
      return "APPROVATO";
    case "N_A":
      return "NON_APPLICABILE";
    case "ACCESSO_IN_ATTESA":
      return "DA_VERIFICARE";
    default:
      return "NON_VERIFICATO";
  }
}

export function mapDeliveryToMaterial(delivery: string): string {
  switch (delivery) {
    case "GIA_CONSEGNATO":
    case "RITIRO_CLIENTE":
      return "DISPONIBILE";
    case "GIORNO_POSA":
    case "DA_CONSEGNARE":
      return "DA_VERIFICARE";
    default:
      return "DA_VERIFICARE";
  }
}

export function labelForSchedaCode(
  options: readonly { code: string; label: string }[],
  code: string,
): string {
  return options.find((o) => o.code === code)?.label ?? code;
}

/**
 * Percentuale allineata ai cluster UI.
 * 100% solo se requisiti OK (nessun gap / alert bloccante).
 * Accesso "in attesa" e documentazione non approvata non contano come compilati.
 */
export function schedaCompletionPercent(input: SchedaOperativaInput): number {
  if (isSchedaOperativaComplete(input)) return 100;

  const total = 8;
  let filled = 0;
  if (isSiteAccessOk(input.siteAccess)) filled += 1;
  if (isHsDocsOk(input.hsDocs)) filled += 1;
  if (
    input.electrical.length > 0 &&
    !(input.electrical.includes("ALTRO") && !input.electricalOther?.trim())
  ) {
    filled += 1;
  }
  if (
    input.civil.length > 0 &&
    !(input.civil.includes("ALTRO") && !input.civilOther?.trim())
  ) {
    filled += 1;
  }
  if (input.otherWorksNa || Boolean(input.otherWorks.trim())) filled += 1;
  if (isDeliveryComplete(input.delivery)) filled += 1;
  if (isUnloadingComplete(input.unloading)) filled += 1;
  if (
    input.liftResponsibility &&
    (isLiftNotRequired(input.liftResponsibility) ||
      (input.liftTypes.length > 0 &&
        !(input.liftTypes.includes("ALTRO") && !input.liftOther?.trim()) &&
        (!isCompanyLiftResponsibility(input.liftResponsibility) ||
          isLiftOnSiteConfirmed(input.liftOnSiteStatus))))
  ) {
    filled += 1;
  }

  return Math.round((Math.min(filled, total) / total) * 100);
}
