/**
 * Valori chiusi del dominio.
 *
 * SQLite non ha enum nativi: questi array/tipi restano la fonte di verita'
 * per etichette UI e validazione Zod. Prisma 6.2+ supporta `enum` sullo
 * schema (TEXT in SQLite, enforcement nel client); una migrazione e' possibile
 * ma non e' ancora applicata. Le liste primitive `String[]` restano non supportate.
 */

export const ROLES = [
  "ADMIN",
  "OPERATIONS_MANAGER",
  "PLANNER",
  "HS_USER",
  "INSTALLATORE",
  "INSTALLATORE_ADMIN",
  "INSTALLATORE_USER",
  "VIEWER",
] as const;
export type Role = (typeof ROLES)[number];

/** Ruoli lato fornitore installatore (incluso legacy INSTALLATORE). */
export const INSTALLER_ROLES = [
  "INSTALLATORE",
  "INSTALLATORE_ADMIN",
  "INSTALLATORE_USER",
] as const;
export type InstallerRole = (typeof INSTALLER_ROLES)[number];

export function isInstallerRole(role: string): role is InstallerRole {
  return (INSTALLER_ROLES as readonly string[]).includes(role);
}

export const MACRO_AREAS = ["NORD", "CENTRO", "SUD", "ISOLE"] as const;
export type MacroArea = (typeof MACRO_AREAS)[number];

export const PRIORITIES = ["BASSA", "NORMALE", "ALTA", "CRITICA"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PROJECT_STATUSES = [
  "BOZZA",
  "DA_COMPLETARE",
  "PRONTA_PER_PROPOSTA",
  "PROPOSTA",
  "CONTROPROPOSTA",
  "PRECONFERMATA",
  "CONFERMATA",
  "GREEN_LIGHT",
  "IN_CORSO",
  "SOSPESA",
  "COMPLETATA",
  "ANNULLATA",
  "ARCHIVIATA",
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PLANNING_STATUSES = [
  "NON_PIANIFICATA",
  "PREPIANIFICATA",
  "IN_PROPOSTA",
  "IN_CONTROPROPOSTA",
  "CONFERMATA",
  "IN_CORSO",
  "COMPLETATA",
  "ANNULLATA",
] as const;
export type PlanningStatus = (typeof PLANNING_STATUSES)[number];

export const COMMENT_VISIBILITIES = [
  "INTERNO_AZIENDA",
  "CONDIVISO_FORNITORE",
] as const;
export type CommentVisibility = (typeof COMMENT_VISIBILITIES)[number];

export const RETURN_VISIT_TYPES = [
  "RITORNO",
  "SNAG",
  "RESIDUO",
  "CORRETTIVO",
  "COMPLETAMENTO_PARZIALE",
] as const;
export type ReturnVisitType = (typeof RETURN_VISIT_TYPES)[number];

export const RETURN_VISIT_STATUSES = [
  "DA_PIANIFICARE",
  "PIANIFICATO",
  "IN_CORSO",
  "COMPLETATO",
  "ANNULLATO",
] as const;
export type ReturnVisitStatus = (typeof RETURN_VISIT_STATUSES)[number];

export const RELIABILITY_LEVELS = ["BASSA", "MEDIA", "ALTA"] as const;
export type ReliabilityLevel = (typeof RELIABILITY_LEVELS)[number];

export const READINESS_STATES = ["VERDE", "GIALLO", "ROSSO", "GRIGIO"] as const;
export type ReadinessState = (typeof READINESS_STATES)[number];

export const READINESS_OVERALLS = [
  "PRONTA",
  "DA_VERIFICARE",
  "BLOCCATA",
  "NON_AVVIATA",
] as const;
export type ReadinessOverall = (typeof READINESS_OVERALLS)[number];

export const RESPONSIBILITIES = [
  "AZIENDA",
  "CLIENTE",
  "INSTALLATORE",
  "TERZO",
] as const;
export type Responsibility = (typeof RESPONSIBILITIES)[number];

export const AVAILABILITY_STATUSES = [
  "DISPONIBILE",
  "NON_DISPONIBILE",
  "PARZIALE",
] as const;
export type AvailabilityStatus = (typeof AVAILABILITY_STATUSES)[number];

export const LIFT_TYPES = [
  "PLE",
  "MULETTO",
  "AUTOGRU",
  "GRU",
  "SOLLEVATORE_TELESCOPICO",
  "CARROPONTE",
  "ALTRO",
] as const;
export type LiftType = (typeof LIFT_TYPES)[number];

export const LIFT_STATUSES = [
  "DA_DEFINIRE",
  "RICHIESTO",
  "PRENOTATO",
  "CONFERMATO",
  "PRESENTE_IN_SITO",
  "NON_DISPONIBILE",
  "ANNULLATO",
] as const;
export type LiftStatus = (typeof LIFT_STATUSES)[number];

export const PROPOSAL_KINDS = [
  "PROPOSTA",
  "CONTROPROPOSTA",
  "CONFERMA_FINALE",
  "RICHIESTA_INFORMAZIONI",
  "INDISPONIBILITA",
] as const;
export type ProposalKind = (typeof PROPOSAL_KINDS)[number];

export const PROPOSAL_STATUSES = [
  "IN_ATTESA",
  "ACCETTATA",
  "RIFIUTATA",
  "SUPERATA",
  "RITIRATA",
] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const ASSIGNMENT_STATUSES = ["ATTIVA", "SUPERATA", "ANNULLATA"] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const ISSUE_CATEGORIES = [
  "CLIENTE_NON_PRONTO",
  "ACCESSO_NEGATO",
  "DOCUMENTAZIONE_HSE",
  "MATERIALE_MANCANTE",
  "MATERIALE_ERRATO",
  "MEZZO_ASSENTE",
  "MEZZO_NON_IDONEO",
  "OPERE_CIVILI_INCOMPLETE",
  "AREA_OCCUPATA",
  "PERSONALE_INDISPONIBILE",
  "MALATTIA",
  "METEO",
  "TRASPORTO",
  "RITARDO_ATTIVITA_PRECEDENTE",
  "RICHIESTA_AGGIUNTIVA_CLIENTE",
  "PROBLEMA_TECNICO",
  "ALTRO",
] as const;
export type IssueCategory = (typeof ISSUE_CATEGORIES)[number];

export const ISSUE_SEVERITIES = ["BASSA", "MEDIA", "ALTA", "CRITICA"] as const;
export type IssueSeverity = (typeof ISSUE_SEVERITIES)[number];

export const ISSUE_STATUSES = [
  "APERTO",
  "IN_GESTIONE",
  "RISOLTO",
  "ANNULLATO",
] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export const ACTIVITY_UPDATE_TYPES = [
  "PARTENZA",
  "ARRIVO_IN_SITO",
  "ATTIVITA_INIZIATA",
  "ATTIVITA_SOSPESA",
  "ATTIVITA_RIPRESA",
  "ATTIVITA_COMPLETATA",
  "NOTA",
] as const;
export type ActivityUpdateType = (typeof ACTIVITY_UPDATE_TYPES)[number];

export const COMPLEXITIES = ["SEMPLICE", "MEDIA", "ALTA"] as const;
export type Complexity = (typeof COMPLEXITIES)[number];

export const CHECK_SEVERITIES = [
  "BLOCCO",
  "RISCHIO",
  "AVVISO",
  "INFORMAZIONE",
] as const;
export type CheckSeverity = (typeof CHECK_SEVERITIES)[number];

export const INSTALLATION_TYPES = ["NUOVA", "SOSTITUZIONE"] as const;
export type InstallationType = (typeof INSTALLATION_TYPES)[number];

export const WORK_AREAS = ["INTERNA", "ESTERNA", "MISTA"] as const;
export type WorkArea = (typeof WORK_AREAS)[number];

export const SITE_TYPES = ["NUOVO", "OPERATIVO"] as const;
export type SiteType = (typeof SITE_TYPES)[number];

export const HANDLING_COMPLEXITIES = [
  "LEGGERO",
  "MEDIO",
  "PESANTE",
  "MOLTO_PESANTE",
] as const;
export type HandlingComplexity = (typeof HANDLING_COMPLEXITIES)[number];

export const FINAL_OUTCOMES = [
  "COMPLETATA_REGOLARMENTE",
  "COMPLETATA_CON_RISERVE",
  "PARZIALE",
  "NON_ESEGUITA",
] as const;
export type FinalOutcome = (typeof FINAL_OUTCOMES)[number];

export const NOTIFICATION_TYPES = [
  "NUOVA_PROPOSTA",
  "NUOVA_CONTROPROPOSTA",
  "PROPOSTA_ACCETTATA",
  "PROPOSTA_RIFIUTATA",
  "SQUADRA_CAMBIATA",
  "DATA_CAMBIATA",
  "GREEN_LIGHT_CONCESSA",
  "GREEN_LIGHT_FORZATA",
  "FORZA_PLANNING",
  "TEAM_INDISPONIBILE",
  "BLOCCO_READINESS",
  "PROBLEMA_APERTO",
  "PROBLEMA_RISOLTO",
  "COMMESSA_IMMINENTE_NON_PRONTA",
  "SOVRAPPOSIZIONE_RILEVATA",
  "CAPACITA_SQUADRA_MODIFICATA",
  "PREPLANNING_ASSEGNATO",
  "PREPLANNING_DA_CONFERMARE",
  "RITORNO_CREATO",
  "AZIONE_RICHIESTA",
  "ACCESSO_NEGATO",
  "CLIENTE_IN_ATTESA",
  "INSTALLATORE_ACCETTATO",
  "INSTALLATORE_PROPOSTA",
  "PIANIFICAZIONE_CONFERMATA",
  "PASSWORD_RESET_REQUESTED",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_CATEGORIES = [
  "AZIONE_RICHIESTA",
  "INFORMAZIONE",
  "RISCHIO",
  "BLOCCO",
  "MODIFICA_DATA",
  "PROPOSTA",
  "PREPLANNING",
  "GREEN_LIGHT",
  "FORZA_PLANNING",
  "RITORNO",
  "PROBLEMA",
  "CAPACITA",
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const OPERATIONAL_OUTCOMES = [
  "PRONTA",
  "DA_VERIFICARE",
  "BLOCCATA",
  "ATTESA_INSTALLATORE",
  "ATTESA_AZIENDA",
  "CONFERMATA_SENZA_GREEN_LIGHT",
] as const;
export type OperationalOutcome = (typeof OPERATIONAL_OUTCOMES)[number];

/** Tono cromatico semaforico usato dalla UI. */
export type Tone = "verde" | "giallo" | "rosso" | "blu" | "grigio" | "arancione";

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

export function isMacroArea(value: string): value is MacroArea {
  return (MACRO_AREAS as readonly string[]).includes(value);
}

export function isReadinessState(value: string): value is ReadinessState {
  return (READINESS_STATES as readonly string[]).includes(value);
}
