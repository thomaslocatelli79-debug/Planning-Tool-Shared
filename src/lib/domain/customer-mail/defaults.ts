import { collapseBlankLines } from "./placeholders";
import type {
  CustomerMailMilestone,
  MasterTemplate,
  MasterTemplateRegistry,
} from "./types";

/** Frasi di fallback del Master Template: non inventano date, restano grammaticali. */
export const DEFAULT_FALLBACK_PHRASES = {
  PREPLANNING_WITHOUT_DATE:
    "Al momento la data di installazione non risulta ancora disponibile nei dati di commessa; Vi contatteremo non appena sarà confermata dal nostro ufficio.",
} as const;

export function composeMasterBody(parts: {
  intro: string;
  main: string;
  closing: string;
}): string {
  return collapseBlankLines(
    [parts.intro, parts.main, parts.closing]
      .map((part) => part.trim())
      .filter(Boolean)
      .join("\n\n"),
  );
}

function template(
  milestone: CustomerMailMilestone,
  parts: { subject: string; intro: string; main: string; closing: string },
): MasterTemplate {
  return {
    milestone,
    subject: parts.subject,
    intro: parts.intro,
    main: parts.main,
    closing: parts.closing,
    body: composeMasterBody(parts),
  };
}

export const DEFAULT_CUSTOMER_MAIL_TEMPLATES: MasterTemplateRegistry = {
  PREPLANNING: template("PREPLANNING", {
    subject:
      "Programmazione installazione – {{PROJECT_ID}} – {{CUSTOMER_NAME}}",
    intro: `Buongiorno,

con la presente desideriamo informarVi che il Vostro ordine relativo alla commessa {{PROJECT_ID}} è stato processato.

In vista della futura installazione, sulla base delle attuali conferme di produzione, la data indicativa / il periodo previsto è {{PREPLANNED_DATE}}.

La data indicata rappresenta al momento una previsione di pianificazione e verrà successivamente confermata dal nostro ufficio.`,
    main: `Vi contatteremo nuovamente per la conferma definitiva della data di installazione e per riepilogare le attività e le predisposizioni necessarie.`,
    closing: `Cordiali saluti`,
  }),
  INSTALLATION_PLANNED: template("INSTALLATION_PLANNED", {
    subject: "Commessa {{PROJECT_ID}} — data di posa {{INSTALLATION_DATE}}",
    intro: `Gentile {{CUSTOMER_NAME}},

la posa relativa alla commessa {{PROJECT_ID}} è pianificata in data {{INSTALLATION_DATE}}.

Sito: {{SITE_NAME}}
{{SITE_ADDRESS}}`,
    main: `Vi chiediamo di verificare gli aspetti a Vostro carico prima della data indicata, così da consentire lo svolgimento regolare dell'intervento.`,
    closing: `Restiamo a disposizione per allineare gli aspetti operativi di cantiere.

Cordiali saluti`,
  }),
  CUSTOMER_PROBLEM: template("CUSTOMER_PROBLEM", {
    subject: "Commessa {{PROJECT_ID}} — richiesta di intervento sul sito",
    intro: `Gentile {{CUSTOMER_NAME}},

con riferimento alla commessa {{PROJECT_ID}} (sito {{SITE_NAME}}) segnaliamo un'anomalia operativa che richiede un Vostro intervento per sbloccare l'attività.

Problema: {{PROBLEM_DESCRIPTION}}
Causa registrata: {{ROOT_CAUSE}}`,
    main: `{{CUSTOMER_ACTION_REQUIRED}}`,
    closing: `Restiamo in attesa di un Vostro riscontro per riprendere la pianificazione nei tempi più brevi possibili.

Cordiali saluti`,
  }),
  COMPLETION: template("COMPLETION", {
    subject:
      "Completamento lavori – Commessa {{PROJECT_ID}} – {{CUSTOMER_NAME}}",
    intro: `Gentile Cliente,

Vi confermiamo che le attività di installazione relative alla commessa {{PROJECT_ID}} – {{PROJECT_TITLE}}, presso {{SITE_NAME}}, sono state completate.`,
    main: `Per eventuali necessità di assistenza tecnica o richieste successive all'installazione, potrete contattare il nostro Servizio Post Vendita all'indirizzo:

{{POST_SALES_EMAIL}}`,
    closing: `RingraziandoVi per la collaborazione,
porgiamo cordiali saluti.

{{COMPANY_LABEL}}`,
  }),
};

export function cloneDefaultTemplate(
  milestone: CustomerMailMilestone,
): MasterTemplate {
  const row = DEFAULT_CUSTOMER_MAIL_TEMPLATES[milestone];
  return { ...row };
}
