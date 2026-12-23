/**
 * Geografia italiana e stima logistica.
 *
 * Nessuna API esterna: la stima e' deterministica e si basa su
 * provincia -> regione -> macro-area piu' una matrice di adiacenza tra
 * macro-aree. I chilometri vengono calcolati realmente solo quando entrambe
 * le commesse hanno latitudine e longitudine; altrimenti si restituisce un
 * intervallo indicativo dichiarato come stima.
 */
import type { MacroArea } from "./enums";

export const REGION_MACRO_AREA: Record<string, MacroArea> = {
  Piemonte: "NORD",
  "Valle d'Aosta": "NORD",
  Liguria: "NORD",
  Lombardia: "NORD",
  "Trentino-Alto Adige": "NORD",
  Veneto: "NORD",
  "Friuli-Venezia Giulia": "NORD",
  "Emilia-Romagna": "NORD",
  Toscana: "CENTRO",
  Umbria: "CENTRO",
  Marche: "CENTRO",
  Lazio: "CENTRO",
  Abruzzo: "SUD",
  Molise: "SUD",
  Campania: "SUD",
  Puglia: "SUD",
  Basilicata: "SUD",
  Calabria: "SUD",
  Sicilia: "ISOLE",
  Sardegna: "ISOLE",
};

export const REGIONS = Object.keys(REGION_MACRO_AREA).sort((a, b) =>
  a.localeCompare(b, "it"),
);

type ProvinceInfo = { code: string; name: string; region: string };

const RAW_PROVINCES: Array<[string, string, string]> = [
  ["TO", "Torino", "Piemonte"],
  ["VC", "Vercelli", "Piemonte"],
  ["NO", "Novara", "Piemonte"],
  ["CN", "Cuneo", "Piemonte"],
  ["AT", "Asti", "Piemonte"],
  ["AL", "Alessandria", "Piemonte"],
  ["BI", "Biella", "Piemonte"],
  ["VB", "Verbano-Cusio-Ossola", "Piemonte"],
  ["AO", "Aosta", "Valle d'Aosta"],
  ["IM", "Imperia", "Liguria"],
  ["SV", "Savona", "Liguria"],
  ["GE", "Genova", "Liguria"],
  ["SP", "La Spezia", "Liguria"],
  ["VA", "Varese", "Lombardia"],
  ["CO", "Como", "Lombardia"],
  ["SO", "Sondrio", "Lombardia"],
  ["MI", "Milano", "Lombardia"],
  ["BG", "Bergamo", "Lombardia"],
  ["BS", "Brescia", "Lombardia"],
  ["PV", "Pavia", "Lombardia"],
  ["CR", "Cremona", "Lombardia"],
  ["MN", "Mantova", "Lombardia"],
  ["LC", "Lecco", "Lombardia"],
  ["LO", "Lodi", "Lombardia"],
  ["MB", "Monza e Brianza", "Lombardia"],
  ["BZ", "Bolzano", "Trentino-Alto Adige"],
  ["TN", "Trento", "Trentino-Alto Adige"],
  ["VR", "Verona", "Veneto"],
  ["VI", "Vicenza", "Veneto"],
  ["BL", "Belluno", "Veneto"],
  ["TV", "Treviso", "Veneto"],
  ["VE", "Venezia", "Veneto"],
  ["PD", "Padova", "Veneto"],
  ["RO", "Rovigo", "Veneto"],
  ["UD", "Udine", "Friuli-Venezia Giulia"],
  ["GO", "Gorizia", "Friuli-Venezia Giulia"],
  ["TS", "Trieste", "Friuli-Venezia Giulia"],
  ["PN", "Pordenone", "Friuli-Venezia Giulia"],
  ["PC", "Piacenza", "Emilia-Romagna"],
  ["PR", "Parma", "Emilia-Romagna"],
  ["RE", "Reggio Emilia", "Emilia-Romagna"],
  ["MO", "Modena", "Emilia-Romagna"],
  ["BO", "Bologna", "Emilia-Romagna"],
  ["FE", "Ferrara", "Emilia-Romagna"],
  ["RA", "Ravenna", "Emilia-Romagna"],
  ["FC", "Forli-Cesena", "Emilia-Romagna"],
  ["RN", "Rimini", "Emilia-Romagna"],
  ["MS", "Massa-Carrara", "Toscana"],
  ["LU", "Lucca", "Toscana"],
  ["PT", "Pistoia", "Toscana"],
  ["FI", "Firenze", "Toscana"],
  ["LI", "Livorno", "Toscana"],
  ["PI", "Pisa", "Toscana"],
  ["AR", "Arezzo", "Toscana"],
  ["SI", "Siena", "Toscana"],
  ["GR", "Grosseto", "Toscana"],
  ["PO", "Prato", "Toscana"],
  ["PG", "Perugia", "Umbria"],
  ["TR", "Terni", "Umbria"],
  ["PU", "Pesaro e Urbino", "Marche"],
  ["AN", "Ancona", "Marche"],
  ["MC", "Macerata", "Marche"],
  ["AP", "Ascoli Piceno", "Marche"],
  ["FM", "Fermo", "Marche"],
  ["VT", "Viterbo", "Lazio"],
  ["RI", "Rieti", "Lazio"],
  ["RM", "Roma", "Lazio"],
  ["LT", "Latina", "Lazio"],
  ["FR", "Frosinone", "Lazio"],
  ["AQ", "L'Aquila", "Abruzzo"],
  ["TE", "Teramo", "Abruzzo"],
  ["PE", "Pescara", "Abruzzo"],
  ["CH", "Chieti", "Abruzzo"],
  ["IS", "Isernia", "Molise"],
  ["CB", "Campobasso", "Molise"],
  ["CE", "Caserta", "Campania"],
  ["BN", "Benevento", "Campania"],
  ["NA", "Napoli", "Campania"],
  ["AV", "Avellino", "Campania"],
  ["SA", "Salerno", "Campania"],
  ["FG", "Foggia", "Puglia"],
  ["BA", "Bari", "Puglia"],
  ["TA", "Taranto", "Puglia"],
  ["BR", "Brindisi", "Puglia"],
  ["LE", "Lecce", "Puglia"],
  ["BT", "Barletta-Andria-Trani", "Puglia"],
  ["PZ", "Potenza", "Basilicata"],
  ["MT", "Matera", "Basilicata"],
  ["CS", "Cosenza", "Calabria"],
  ["CZ", "Catanzaro", "Calabria"],
  ["RC", "Reggio Calabria", "Calabria"],
  ["KR", "Crotone", "Calabria"],
  ["VV", "Vibo Valentia", "Calabria"],
  ["TP", "Trapani", "Sicilia"],
  ["PA", "Palermo", "Sicilia"],
  ["ME", "Messina", "Sicilia"],
  ["AG", "Agrigento", "Sicilia"],
  ["CL", "Caltanissetta", "Sicilia"],
  ["EN", "Enna", "Sicilia"],
  ["CT", "Catania", "Sicilia"],
  ["RG", "Ragusa", "Sicilia"],
  ["SR", "Siracusa", "Sicilia"],
  ["SS", "Sassari", "Sardegna"],
  ["NU", "Nuoro", "Sardegna"],
  ["CA", "Cagliari", "Sardegna"],
  ["OR", "Oristano", "Sardegna"],
  ["SU", "Sud Sardegna", "Sardegna"],
];

export const PROVINCES: Record<string, ProvinceInfo> = Object.fromEntries(
  RAW_PROVINCES.map(([code, name, region]) => [code, { code, name, region }]),
);

export const PROVINCE_CODES = RAW_PROVINCES.map(([code]) => code).sort();

export function provinceInfo(code: string | null | undefined): ProvinceInfo | null {
  if (!code) return null;
  return PROVINCES[code.trim().toUpperCase()] ?? null;
}

export function regionOfProvince(code: string | null | undefined): string | null {
  return provinceInfo(code)?.region ?? null;
}

export function macroAreaOfRegion(region: string | null | undefined): MacroArea | null {
  if (!region) return null;
  return REGION_MACRO_AREA[region] ?? null;
}

export function macroAreaOfProvince(code: string | null | undefined): MacroArea | null {
  return macroAreaOfRegion(regionOfProvince(code));
}

/** Macro-aree considerate confinanti tra loro. */
const MACRO_AREA_ADJACENCY: Record<MacroArea, MacroArea[]> = {
  NORD: ["CENTRO"],
  CENTRO: ["NORD", "SUD"],
  SUD: ["CENTRO", "ISOLE"],
  ISOLE: ["SUD"],
};

export const LOGISTIC_LEVELS = [
  "MINIMO",
  "BASSO",
  "MEDIO",
  "ALTO",
  "MOLTO_ALTO",
  "SCONOSCIUTO",
] as const;
export type LogisticLevel = (typeof LOGISTIC_LEVELS)[number];

export const LOGISTIC_LEVEL_LABELS: Record<LogisticLevel, string> = {
  MINIMO: "Costo logistico minimo",
  BASSO: "Costo logistico basso",
  MEDIO: "Costo logistico medio",
  ALTO: "Costo logistico alto",
  MOLTO_ALTO: "Costo logistico molto alto",
  SCONOSCIUTO: "Costo logistico non stimabile",
};

/** Penalita' 0..1 usata dallo scoring (0 = nessun costo). */
const LOGISTIC_PENALTY: Record<LogisticLevel, number> = {
  MINIMO: 0,
  BASSO: 0.2,
  MEDIO: 0.5,
  ALTO: 0.8,
  MOLTO_ALTO: 1,
  SCONOSCIUTO: 0.5,
};

/** Intervallo chilometrico puramente indicativo per livello. */
const LOGISTIC_KM_RANGE: Record<LogisticLevel, string> = {
  MINIMO: "circa 0-50 km",
  BASSO: "circa 50-150 km",
  MEDIO: "circa 150-400 km",
  ALTO: "circa 400-800 km",
  MOLTO_ALTO: "oltre 800 km, con possibile traghetto",
  SCONOSCIUTO: "non stimabile",
};

export type LogisticEstimate = {
  level: LogisticLevel;
  label: string;
  penalty: number;
  estimatedKmRange: string;
  fromMacroArea: MacroArea | null;
  toMacroArea: MacroArea | null;
  isEstimate: true;
  note: string;
};

/**
 * Stima il costo logistico tra due province italiane.
 * Non usa API e non pretende precisione: e' una stima logistica.
 */
export function estimateLogistics(
  fromProvince: string | null | undefined,
  toProvince: string | null | undefined,
): LogisticEstimate {
  const from = provinceInfo(fromProvince);
  const to = provinceInfo(toProvince);
  const fromMacro = from ? macroAreaOfRegion(from.region) : null;
  const toMacro = to ? macroAreaOfRegion(to.region) : null;

  let level: LogisticLevel = "SCONOSCIUTO";

  if (from && to) {
    if (from.code === to.code) {
      level = "MINIMO";
    } else if (from.region === to.region) {
      level = "BASSO";
    } else if (fromMacro && toMacro && fromMacro === toMacro) {
      level = "MEDIO";
    } else if (
      fromMacro &&
      toMacro &&
      MACRO_AREA_ADJACENCY[fromMacro].includes(toMacro)
    ) {
      // Il passaggio da/verso le Isole implica sempre un trasferimento marittimo.
      level = fromMacro === "ISOLE" || toMacro === "ISOLE" ? "MOLTO_ALTO" : "ALTO";
    } else {
      level = "MOLTO_ALTO";
    }
  }

  return {
    level,
    label: LOGISTIC_LEVEL_LABELS[level],
    penalty: LOGISTIC_PENALTY[level],
    estimatedKmRange: LOGISTIC_KM_RANGE[level],
    fromMacroArea: fromMacro,
    toMacroArea: toMacro,
    isEstimate: true,
    note: "Stima logistica calcolata su province e macro-aree, senza servizi cartografici esterni.",
  };
}

/** Distanza reale in km, disponibile solo se entrambe le coordinate esistono. */
export function haversineKm(
  a: { latitude?: number | null; longitude?: number | null },
  b: { latitude?: number | null; longitude?: number | null },
): number | null {
  if (
    a.latitude == null ||
    a.longitude == null ||
    b.latitude == null ||
    b.longitude == null
  ) {
    return null;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * earthRadiusKm * Math.asin(Math.sqrt(h)));
}

/** Link Google Maps generato dall'indirizzo, senza chiavi API. */
export function buildMapsUrl(parts: {
  siteAddress?: string | null;
  zipCode?: string | null;
  city?: string | null;
  province?: string | null;
}): string {
  const query = [parts.siteAddress, parts.zipCode, parts.city, parts.province]
    .map((p) => (p ?? "").trim())
    .filter(Boolean)
    .join(", ");
  if (!query) return "";
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
