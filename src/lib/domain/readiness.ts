/**
 * Readiness operativa: template delle 20 voci standard e calcolo dello stato
 * complessivo. Funzioni pure, senza accesso al database.
 */
import type {
  ReadinessOverall,
  ReadinessState,
  Responsibility,
  Role,
} from "./enums";

export type ReadinessTemplateItem = {
  code: string;
  label: string;
  sortOrder: number;
  defaultResponsibility: Responsibility;
  isBlocking: boolean;
  /** Se true la voce puo' essere portata a VERDE solo da Planner/Operations/Admin. */
  restricted: boolean;
  hint: string;
};

/** Codici delle due voci riservate all'Azienda (contatto cliente e data). */
export const READINESS_CODE_CUSTOMER_CONTACTED = "CLIENTE_CONTATTATO";
export const READINESS_CODE_DATE_AGREED = "DATA_CONCORDATA";

export const READINESS_TEMPLATE: readonly ReadinessTemplateItem[] = [
  {
    code: READINESS_CODE_CUSTOMER_CONTACTED,
    label: "Cliente contattato",
    sortOrder: 1,
    defaultResponsibility: "AZIENDA",
    isBlocking: true,
    restricted: true,
    hint: "Il contatto con il cliente finale e' sempre a cura dell'Azienda.",
  },
  {
    code: READINESS_CODE_DATE_AGREED,
    label: "Data concordata con il cliente",
    sortOrder: 2,
    defaultResponsibility: "AZIENDA",
    isBlocking: true,
    restricted: true,
    hint: "Solo l'Azienda puo' dichiarare la data concordata con il cliente.",
  },
  {
    code: "ACCESSO_AUTORIZZATO",
    label: "Accesso al cantiere autorizzato",
    sortOrder: 3,
    defaultResponsibility: "CLIENTE",
    isBlocking: true,
    restricted: false,
    hint: "Autorizzazione di ingresso in sito per squadra e mezzi.",
  },
  {
    code: "HSE_APPROVATA",
    label: "Documentazione HSE approvata",
    sortOrder: 4,
    defaultResponsibility: "INSTALLATORE",
    isBlocking: true,
    restricted: false,
    hint: "POS, DUVRI e documenti sicurezza approvati dal committente.",
  },
  {
    code: "ACCREDITAMENTO",
    label: "Accreditamento personale completato",
    sortOrder: 5,
    defaultResponsibility: "INSTALLATORE",
    isBlocking: true,
    restricted: false,
    hint: "Nominativi e badge dei tecnici comunicati e accettati.",
  },
  {
    code: "PERMESSI_SPECIALI",
    label: "Permessi speciali disponibili",
    sortOrder: 6,
    defaultResponsibility: "AZIENDA",
    isBlocking: false,
    restricted: false,
    hint: "Occupazione suolo, ZTL, permessi di lavoro a caldo o in quota.",
  },
  {
    code: "MATERIALE_DISPONIBILE",
    label: "Materiale disponibile",
    sortOrder: 7,
    defaultResponsibility: "AZIENDA",
    isBlocking: true,
    restricted: false,
    hint: "Il materiale esiste ed e' pronto alla spedizione.",
  },
  {
    code: "MATERIALE_IN_SITO",
    label: "Materiale gia' in sito",
    sortOrder: 8,
    defaultResponsibility: "AZIENDA",
    isBlocking: false,
    restricted: false,
    hint: "Segnare non applicabile se la consegna avviene con la squadra.",
  },
  {
    code: "MATERIALE_VERIFICATO",
    label: "Materiale verificato e completo",
    sortOrder: 9,
    defaultResponsibility: "AZIENDA",
    isBlocking: true,
    restricted: false,
    hint: "Verifica quantita' e integrita' prima dell'intervento.",
  },
  {
    code: "OPERE_CIVILI",
    label: "Opere civili completate",
    sortOrder: 10,
    defaultResponsibility: "CLIENTE",
    isBlocking: true,
    restricted: false,
    hint: "Opere preliminari a carico del cliente terminate.",
  },
  {
    code: "STRUTTURE_PREDISPOSIZIONI",
    label: "Strutture o predisposizioni completate",
    sortOrder: 11,
    defaultResponsibility: "CLIENTE",
    isBlocking: true,
    restricted: false,
    hint: "Controtelai, staffe, predisposizioni elettriche.",
  },
  {
    code: "AREA_LIBERA",
    label: "Area di lavoro libera",
    sortOrder: 12,
    defaultResponsibility: "CLIENTE",
    isBlocking: true,
    restricted: false,
    hint: "Area sgombra e utilizzabile nelle date previste.",
  },
  {
    code: "ENERGIA_ELETTRICA",
    label: "Energia elettrica disponibile",
    sortOrder: 13,
    defaultResponsibility: "CLIENTE",
    isBlocking: true,
    restricted: false,
    hint: "Alimentazione di cantiere disponibile per utensili e collaudo.",
  },
  {
    code: "MEZZI_CONFERMATI",
    label: "Mezzi di sollevamento confermati",
    sortOrder: 14,
    defaultResponsibility: "AZIENDA",
    isBlocking: true,
    restricted: false,
    hint: "Collegata al blocco Mezzi: nessun mezzo obbligatorio in sospeso.",
  },
  {
    code: "RESPONSABILE_MEZZO",
    label: "Responsabile del mezzo identificato",
    sortOrder: 15,
    defaultResponsibility: "AZIENDA",
    isBlocking: false,
    restricted: false,
    hint: "Deve essere chiaro a chi e' a carico il mezzo.",
  },
  {
    code: "SCARICO_MATERIALE",
    label: "Scarico materiale organizzato",
    sortOrder: 16,
    defaultResponsibility: "INSTALLATORE",
    isBlocking: false,
    restricted: false,
    hint: "Chi scarica, con quali mezzi e in quale orario.",
  },
  {
    code: "STOCCAGGIO",
    label: "Stoccaggio disponibile",
    sortOrder: 17,
    defaultResponsibility: "CLIENTE",
    isBlocking: false,
    restricted: false,
    hint: "Area coperta o recintata per il materiale.",
  },
  {
    code: "ORARI_CONFERMATI",
    label: "Orari di lavoro confermati",
    sortOrder: 18,
    defaultResponsibility: "AZIENDA",
    isBlocking: false,
    restricted: false,
    hint: "Fasce orarie ammesse dal sito, eventuale lavoro notturno.",
  },
  {
    code: "REFERENTE_IN_SITO",
    label: "Referente presente in sito",
    sortOrder: 19,
    defaultResponsibility: "CLIENTE",
    isBlocking: false,
    restricted: false,
    hint: "Persona raggiungibile in cantiere nelle date previste.",
  },
  {
    code: "INTERFERENZE",
    label: "Interferenze operative gestite",
    sortOrder: 20,
    defaultResponsibility: "INSTALLATORE",
    isBlocking: false,
    restricted: false,
    hint: "Altre imprese, produzione attiva, vincoli di reparto.",
  },
] as const;

export type ReadinessItemInput = {
  code: string;
  label?: string;
  state: ReadinessState;
  isBlocking: boolean;
  responsibility: Responsibility;
  dueDate?: Date | null;
  ownerName?: string | null;
};

export type ReadinessSummary = {
  /** Percentuale calcolata sulle sole voci applicabili (non GRIGIO). */
  percent: number;
  overall: ReadinessOverall;
  applicableCount: number;
  greenCount: number;
  yellowCount: number;
  blockingOpenCount: number;
  /** Voci bloccanti applicabili non ancora verdi. */
  blockingOpen: ReadinessItemInput[];
  customerContacted: boolean;
  dateAgreed: boolean;
  allBlockingGreen: boolean;
};

/**
 * Calcola percentuale, blocchi aperti e stato complessivo della readiness.
 * Le voci GRIGIO (non applicabili) sono escluse dal calcolo.
 */
export function computeReadiness(items: ReadinessItemInput[]): ReadinessSummary {
  const applicable = items.filter((item) => item.state !== "GRIGIO");
  const greenCount = applicable.filter((item) => item.state === "VERDE").length;
  const yellowCount = applicable.filter((item) => item.state === "GIALLO").length;
  const blockingOpen = applicable.filter(
    (item) => item.isBlocking && item.state !== "VERDE",
  );
  const redCount = applicable.filter((item) => item.state === "ROSSO").length;

  const applicableCount = applicable.length;
  const percent =
    applicableCount === 0 ? 0 : Math.round((greenCount / applicableCount) * 100);

  const customerContacted = items.some(
    (item) =>
      item.code === READINESS_CODE_CUSTOMER_CONTACTED && item.state === "VERDE",
  );
  const dateAgreed = items.some(
    (item) => item.code === READINESS_CODE_DATE_AGREED && item.state === "VERDE",
  );

  let overall: ReadinessOverall;
  if (applicableCount === 0) {
    overall = "NON_AVVIATA";
  } else if (redCount > 0 || blockingOpen.length > 0) {
    overall = redCount > 0 ? "BLOCCATA" : "DA_VERIFICARE";
  } else if (greenCount === applicableCount) {
    overall = "PRONTA";
  } else {
    overall = "DA_VERIFICARE";
  }

  // Una voce bloccante non verde impedisce comunque lo stato PRONTA.
  if (overall === "PRONTA" && blockingOpen.length > 0) {
    overall = "DA_VERIFICARE";
  }

  return {
    percent,
    overall,
    applicableCount,
    greenCount,
    yellowCount,
    blockingOpenCount: blockingOpen.length,
    blockingOpen,
    customerContacted,
    dateAgreed,
    allBlockingGreen: blockingOpen.length === 0,
  };
}

/** Ruoli autorizzati a portare a VERDE le voci riservate all'Azienda. */
const ROLES_ALLOWED_ON_RESTRICTED: readonly Role[] = [
  "ADMIN",
  "OPERATIONS_MANAGER",
  "PLANNER",
];

export function isRestrictedReadinessCode(code: string): boolean {
  return (
    code === READINESS_CODE_CUSTOMER_CONTACTED ||
    code === READINESS_CODE_DATE_AGREED
  );
}

/**
 * "Cliente contattato" e "Data concordata" possono essere portate a verde
 * soltanto da Planner, Operations Manager o Admin.
 */
export function canSetReadinessState(
  role: Role,
  code: string,
  nextState: ReadinessState,
): boolean {
  if (role === "VIEWER") return false;
  if (!isRestrictedReadinessCode(code)) return true;
  if (nextState !== "VERDE") {
    // Anche il declassamento delle voci riservate resta all'Azienda.
    return ROLES_ALLOWED_ON_RESTRICTED.includes(role);
  }
  return ROLES_ALLOWED_ON_RESTRICTED.includes(role);
}
