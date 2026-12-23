/**
 * Cataloghi configurabili Admin (Personalizzazione).
 * Seed produzione e UI usano questi default; l'Admin puo' disattivare/aggiungere.
 */

export type ConfigCatalogItem = {
  code: string;
  label: string;
  requiresText?: boolean;
};

export type ConfigCatalog = {
  category: string;
  label: string;
  items: ConfigCatalogItem[];
};

export const CONFIG_CATEGORIES = [
  "ELECTRICAL_WORK",
  "CIVIL_WORK",
  "LIFT_EQUIPMENT",
  "PROBLEM_CAUSE",
  "PROBLEM_RESOLUTION",
  "DELIVERY_STATUS",
  "UNLOADING_STATUS",
  "ACCESS_STATUS",
  "HS_ITEM_STATUS",
  "LIFT_RESPONSIBILITY",
  "PRODUCT_TYPE",
] as const;
export type ConfigCategory = (typeof CONFIG_CATEGORIES)[number];

export const DEFAULT_CONFIG_CATALOGS: ConfigCatalog[] = [
  {
    category: "ACCESS_STATUS",
    label: "Accesso sito",
    items: [
      { code: "NON_VERIFICATO", label: "Non verificato" },
      { code: "DA_VERIFICARE", label: "Da verificare" },
      { code: "APPROVATO", label: "Approvato" },
      { code: "NON_APPLICABILE", label: "N/A" },
    ],
  },
  {
    category: "HS_ITEM_STATUS",
    label: "Stato voce H&S",
    items: [
      { code: "OK", label: "OK" },
      { code: "NOT_OK", label: "Non OK" },
      { code: "DA_VERIFICARE", label: "Da verificare" },
      { code: "NON_APPLICABILE", label: "N/A" },
    ],
  },
  {
    category: "ELECTRICAL_WORK",
    label: "Predisposizioni elettriche",
    items: [
      {
        code: "LINEA_ALIMENTAZIONE_QUADRO",
        label:
          "Realizzazione linea alimentazione elettrica e allaccio al quadro portone",
      },
      {
        code: "LINEA_INTERBLOCCO",
        label:
          "Realizzazione linea per interblocco porte (canalizzazione e caveria)",
      },
      {
        code: "SPOSTAMENTO_APPARATI",
        label: "Spostamento apparati elettrici interferenti",
      },
      {
        code: "IMPIANTI_INTERFACCIA",
        label:
          "Realizzazione e collegamento impianti di interfaccia (PLC, BMS, ecc.)",
      },
      { code: "ALTRO", label: "Altro", requiresText: true },
      { code: "NON_APPLICABILE", label: "N/A" },
      { code: "DA_VERIFICARE", label: "Da verificare" },
    ],
  },
  {
    category: "CIVIL_WORK",
    label: "Opere edili / predisposizioni",
    items: [
      { code: "FOSSA_RAMPA", label: "Realizzazione fossa rampa" },
      { code: "DEMOLIZIONE_MURO", label: "Demolizione muro" },
      {
        code: "DEMOLIZIONE_CORDOLI",
        label: "Demolizione cordoli e/o elementi interferenti",
      },
      { code: "PARETE_MURATURA", label: "Realizzazione parete in muratura" },
      {
        code: "PARETE_CARTONGESSO",
        label: "Realizzazione parete cartongesso con rinforzo",
      },
      { code: "RIPRISTINO_PARETE", label: "Ripristino e rasatura parete" },
      {
        code: "FORI_CAVI",
        label: "Realizzazione fori/carotaggi per passaggio cavi",
      },
      { code: "PAVIMENTAZIONE", label: "Realizzazione pavimentazione" },
      {
        code: "STRUTTURA_ACCIAIO",
        label:
          "Realizzazione struttura d'acciaio/baraccatura per sostegno e fissaggio portone",
      },
      { code: "ADEGUAMENTO_VANO", label: "Adeguamento vano con rinforzi" },
      { code: "POSA_CONTROTELAIO", label: "Posa controtelaio" },
      { code: "SIGILLATURE", label: "Sigillature" },
      { code: "ALTRO", label: "Altro", requiresText: true },
      { code: "NON_APPLICABILE", label: "N/A" },
      { code: "DA_VERIFICARE", label: "Da verificare" },
    ],
  },
  {
    category: "LIFT_RESPONSIBILITY",
    label: "Responsabilita' mezzi",
    items: [
      { code: "AZIENDA", label: "Azienda" },
      { code: "CLIENTE", label: "Cliente" },
      { code: "INSTALLATORE", label: "Installatore" },
      { code: "NON_RICHIESTI", label: "Non richiesti" },
      { code: "DA_DEFINIRE", label: "Da definire" },
    ],
  },
  {
    category: "LIFT_EQUIPMENT",
    label: "Mezzi di sollevamento",
    items: [
      { code: "PLE", label: "PLE" },
      { code: "MULETTO_RUOTE_BIANCHE", label: "Muletto ruote bianche" },
      { code: "MANITOU", label: "Manitou" },
      { code: "PIATTAFORMA_ARTICOLATA", label: "Piattaforma articolata" },
      { code: "MEZZO_SPECIALE", label: "Mezzo speciale" },
      { code: "ALTRO", label: "Altro", requiresText: true },
    ],
  },
  {
    category: "DELIVERY_STATUS",
    label: "Consegna merce",
    items: [
      { code: "GIA_EFFETTUATA", label: "Consegna merce gia' effettuata" },
      { code: "GIORNO_POSA", label: "Consegna merce il giorno di posa" },
      { code: "RITIRO_CLIENTE", label: "Ritiro effettuato dal cliente" },
      { code: "DA_DEFINIRE", label: "Da definire" },
      { code: "NON_APPLICABILE", label: "N/A" },
    ],
  },
  {
    category: "UNLOADING_STATUS",
    label: "Scarico merce",
    items: [
      { code: "CLIENTE", label: "Scarico a carico cliente" },
      { code: "AZIENDA", label: "Scarico a carico nostro" },
      { code: "INSTALLATORE", label: "Scarico a carico Installatore" },
      { code: "DA_DEFINIRE", label: "Da definire" },
      { code: "NON_APPLICABILE", label: "N/A" },
    ],
  },
  {
    category: "PROBLEM_CAUSE",
    label: "Cause problema",
    items: [
      { code: "SITO_NON_PRONTO", label: "Sito non pronto" },
      {
        code: "PREDISPOSIZIONI_ERRATE",
        label: "Opere di predisposizione errate",
      },
      { code: "MANCA_MATERIALE", label: "Manca materiale" },
      { code: "MATERIALE_NON_ARRIVATO", label: "Materiale non arrivato" },
      { code: "ERRORE_PRODUZIONE", label: "Errore produzione" },
      {
        code: "ERRORE_MISURE",
        label: "Errore misure o configurazione prodotto",
      },
      {
        code: "MEZZI_NON_PRESENTI",
        label: "Mezzi di sollevamento non presenti",
      },
      {
        code: "MEZZI_SBAGLIATI",
        label: "Mezzi di sollevamento sbagliati / non funzionanti",
      },
      { code: "INDISPONIBILITA_SQUADRA", label: "Indisponibilita' della squadra" },
      { code: "ALTRO", label: "Altro", requiresText: true },
    ],
  },
  {
    category: "PROBLEM_RESOLUTION",
    label: "Come è stato risolto",
    items: [
      { code: "SITO_SBLOCCATO", label: "Sito predisposto / sbloccato" },
      { code: "MATERIALE_OK", label: "Materiale consegnato / disponibile" },
      { code: "SQUADRA_SOSTITUITA", label: "Squadra sostituita" },
      { code: "CLIENTE_OK", label: "Cliente ha confermato la nuova data" },
      { code: "MEZZI_OK", label: "Mezzi di sollevamento sistemati" },
      { code: "RIPIANIFICATO", label: "Ripianificato su nuova data" },
      { code: "ALTRO", label: "Altro" },
    ],
  },
  {
    category: "PRODUCT_TYPE",
    label: "Products to Install",
    items: [],
  },
];
