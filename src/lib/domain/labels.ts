/**
 * Etichette di visualizzazione in inglese e toni semaforici.
 * I codici persistiti restano le chiavi. Nessun codice tecnico va mostrato
 * all'utente: si passa sempre da queste mappe.
 */
import type {
  ActivityUpdateType,
  AssignmentStatus,
  AvailabilityStatus,
  CheckSeverity,
  Complexity,
  FinalOutcome,
  HandlingComplexity,
  InstallationType,
  IssueCategory,
  IssueSeverity,
  IssueStatus,
  LiftStatus,
  LiftType,
  MacroArea,
  NotificationType,
  OperationalOutcome,
  PlanningStatus,
  Priority,
  ProjectStatus,
  ProposalKind,
  ProposalStatus,
  ReadinessOverall,
  ReadinessState,
  Responsibility,
  Role,
  SiteType,
  Tone,
  WorkArea,
} from "./enums";

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrator",
  OPERATIONS_MANAGER: "Operations Manager",
  PLANNER: "Planner",
  HS_USER: "H&S user",
  INSTALLATORE: "Installer",
  INSTALLATORE_ADMIN: "Installer (supplier admin)",
  INSTALLATORE_USER: "Installer (field)",
  VIEWER: "Read-only",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  ADMIN: "Manages everything: users, customisation, backup and audit.",
  OPERATIONS_MANAGER:
    "Sees every project, approves, resolves conflicts and can force decisions.",
  PLANNER:
    "Creates projects, proposes dates, updates readiness and confirms planning.",
  HS_USER:
    "Reviews site access and H&S documentation on projects, without planning administration.",
  INSTALLATORE:
    "Sees only their own projects, declares crew availability, and confirms or counterproposes.",
  INSTALLATORE_ADMIN:
    "Manages crews and capacity for their supplier, accepts proposals and assigns crews.",
  INSTALLATORE_USER:
    "Sees assigned work, updates progress and opens issues, without changing crew structure.",
  VIEWER: "Can only view data, without changing it.",
};

export const MACRO_AREA_LABELS: Record<MacroArea, string> = {
  NORD: "North",
  CENTRO: "Centre",
  SUD: "South",
  ISOLE: "Islands",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  BASSA: "Low",
  NORMALE: "Normal",
  ALTA: "High",
  CRITICA: "Critical",
};

export const PRIORITY_TONES: Record<Priority, Tone> = {
  BASSA: "grigio",
  NORMALE: "blu",
  ALTA: "giallo",
  CRITICA: "rosso",
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  BOZZA: "Draft",
  DA_COMPLETARE: "To complete",
  PRONTA_PER_PROPOSTA: "Ready for proposal",
  PROPOSTA: "Proposal sent",
  CONTROPROPOSTA: "Counterproposal received",
  PRECONFERMATA: "Preconfirmed",
  CONFERMATA: "Confirmed",
  GREEN_LIGHT: "Confirmed",
  IN_CORSO: "In progress",
  SOSPESA: "Suspended",
  COMPLETATA: "Completed",
  ANNULLATA: "Cancelled",
  ARCHIVIATA: "Archived",
};

export const PROJECT_STATUS_TONES: Record<ProjectStatus, Tone> = {
  BOZZA: "grigio",
  DA_COMPLETARE: "giallo",
  PRONTA_PER_PROPOSTA: "blu",
  PROPOSTA: "blu",
  CONTROPROPOSTA: "giallo",
  PRECONFERMATA: "giallo",
  CONFERMATA: "verde",
  GREEN_LIGHT: "verde",
  IN_CORSO: "blu",
  SOSPESA: "rosso",
  COMPLETATA: "grigio",
  ANNULLATA: "grigio",
  ARCHIVIATA: "grigio",
};

export const PLANNING_STATUS_LABELS: Record<PlanningStatus, string> = {
  NON_PIANIFICATA: "Not planned",
  PREPIANIFICATA: "Preplanning",
  IN_PROPOSTA: "Proposal pending",
  IN_CONTROPROPOSTA: "Counterproposal pending",
  CONFERMATA: "Planning confirmed",
  IN_CORSO: "In progress",
  COMPLETATA: "Completed",
  ANNULLATA: "Cancelled",
};

export const PLANNING_STATUS_TONES: Record<PlanningStatus, Tone> = {
  NON_PIANIFICATA: "grigio",
  PREPIANIFICATA: "giallo",
  IN_PROPOSTA: "blu",
  IN_CONTROPROPOSTA: "giallo",
  CONFERMATA: "verde",
  IN_CORSO: "blu",
  COMPLETATA: "grigio",
  ANNULLATA: "grigio",
};

export const READINESS_STATE_LABELS: Record<ReadinessState, string> = {
  VERDE: "Ready",
  GIALLO: "To verify",
  ROSSO: "Blocking",
  GRIGIO: "Not applicable",
};

export const READINESS_STATE_TONES: Record<ReadinessState, Tone> = {
  VERDE: "verde",
  GIALLO: "giallo",
  ROSSO: "rosso",
  GRIGIO: "grigio",
};

export const READINESS_OVERALL_LABELS: Record<ReadinessOverall, string> = {
  PRONTA: "Readiness complete",
  DA_VERIFICARE: "Readiness to verify",
  BLOCCATA: "Readiness blocked",
  NON_AVVIATA: "Readiness not started",
};

export const READINESS_OVERALL_TONES: Record<ReadinessOverall, Tone> = {
  PRONTA: "verde",
  DA_VERIFICARE: "giallo",
  BLOCCATA: "rosso",
  NON_AVVIATA: "grigio",
};

export const RESPONSIBILITY_LABELS: Record<Responsibility, string> = {
  AZIENDA: "Company",
  CLIENTE: "Customer",
  INSTALLATORE: "Installer",
  TERZO: "Third party",
};

export const AVAILABILITY_STATUS_LABELS: Record<AvailabilityStatus, string> = {
  DISPONIBILE: "Available",
  NON_DISPONIBILE: "Unavailable",
  PARZIALE: "Partially available",
};

export const AVAILABILITY_STATUS_TONES: Record<AvailabilityStatus, Tone> = {
  DISPONIBILE: "verde",
  NON_DISPONIBILE: "rosso",
  PARZIALE: "giallo",
};

export const LIFT_TYPE_LABELS: Record<LiftType, string> = {
  PLE: "Aerial platform (MEWP)",
  MULETTO: "Forklift",
  AUTOGRU: "Truck crane",
  GRU: "Crane",
  SOLLEVATORE_TELESCOPICO: "Telescopic handler",
  CARROPONTE: "Overhead crane",
  ALTRO: "Other equipment",
};

export const LIFT_STATUS_LABELS: Record<LiftStatus, string> = {
  DA_DEFINIRE: "To be defined",
  RICHIESTO: "Requested",
  PRENOTATO: "Booked",
  CONFERMATO: "Confirmed",
  PRESENTE_IN_SITO: "On site",
  NON_DISPONIBILE: "Unavailable",
  ANNULLATO: "Cancelled",
};

export const LIFT_STATUS_TONES: Record<LiftStatus, Tone> = {
  DA_DEFINIRE: "grigio",
  RICHIESTO: "giallo",
  PRENOTATO: "giallo",
  CONFERMATO: "verde",
  PRESENTE_IN_SITO: "verde",
  NON_DISPONIBILE: "rosso",
  ANNULLATO: "grigio",
};

export const PROPOSAL_KIND_LABELS: Record<ProposalKind, string> = {
  PROPOSTA: "Proposal",
  CONTROPROPOSTA: "Counterproposal",
  CONFERMA_FINALE: "Final confirmation",
  RICHIESTA_INFORMAZIONI: "Information request",
  INDISPONIBILITA: "Unavailability notice",
};

export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  IN_ATTESA: "Awaiting response",
  ACCETTATA: "Accepted",
  RIFIUTATA: "Rejected",
  SUPERATA: "Superseded",
  RITIRATA: "Withdrawn",
};

export const PROPOSAL_STATUS_TONES: Record<ProposalStatus, Tone> = {
  IN_ATTESA: "giallo",
  ACCETTATA: "verde",
  RIFIUTATA: "rosso",
  SUPERATA: "grigio",
  RITIRATA: "grigio",
};

export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, string> = {
  ATTIVA: "Active",
  SUPERATA: "Superseded",
  ANNULLATA: "Cancelled",
};

export const ISSUE_CATEGORY_LABELS: Record<IssueCategory, string> = {
  CLIENTE_NON_PRONTO: "Customer not ready",
  ACCESSO_NEGATO: "Access denied",
  DOCUMENTAZIONE_HSE: "HSE documentation",
  MATERIALE_MANCANTE: "Material missing",
  MATERIALE_ERRATO: "Wrong material",
  MEZZO_ASSENTE: "Lifting equipment absent",
  MEZZO_NON_IDONEO: "Unsuitable lifting equipment",
  OPERE_CIVILI_INCOMPLETE: "Civil works incomplete",
  AREA_OCCUPATA: "Area occupied",
  PERSONALE_INDISPONIBILE: "Crew unavailable",
  MALATTIA: "Sick leave",
  METEO: "Weather",
  TRASPORTO: "Transport",
  RITARDO_ATTIVITA_PRECEDENTE: "Previous activity delayed",
  RICHIESTA_AGGIUNTIVA_CLIENTE: "Additional customer request",
  PROBLEMA_TECNICO: "Technical issue",
  ALTRO: "Other",
};

/**
 * Italian category names inserted into Master Mail (ROOT_CAUSE).
 * Frozen: the mail defaults and generated wording stay Italian.
 */
export const ISSUE_CATEGORY_MAIL_LABELS: Record<IssueCategory, string> = {
  CLIENTE_NON_PRONTO: "Cliente non pronto",
  ACCESSO_NEGATO: "Accesso negato",
  DOCUMENTAZIONE_HSE: "Documentazione HSE",
  MATERIALE_MANCANTE: "Materiale mancante",
  MATERIALE_ERRATO: "Materiale errato",
  MEZZO_ASSENTE: "Mezzo assente",
  MEZZO_NON_IDONEO: "Mezzo non idoneo",
  OPERE_CIVILI_INCOMPLETE: "Opere civili incomplete",
  AREA_OCCUPATA: "Area occupata",
  PERSONALE_INDISPONIBILE: "Personale indisponibile",
  MALATTIA: "Malattia",
  METEO: "Meteo",
  TRASPORTO: "Trasporto",
  RITARDO_ATTIVITA_PRECEDENTE: "Ritardo attivita' precedente",
  RICHIESTA_AGGIUNTIVA_CLIENTE: "Richiesta aggiuntiva del cliente",
  PROBLEMA_TECNICO: "Problema tecnico",
  ALTRO: "Altro",
};

export const ISSUE_SEVERITY_LABELS: Record<IssueSeverity, string> = {
  BASSA: "Low",
  MEDIA: "Medium",
  ALTA: "High",
  CRITICA: "Critical",
};

export const ISSUE_SEVERITY_TONES: Record<IssueSeverity, Tone> = {
  BASSA: "grigio",
  MEDIA: "blu",
  ALTA: "giallo",
  CRITICA: "rosso",
};

export const ISSUE_STATUS_LABELS: Record<IssueStatus, string> = {
  APERTO: "Open",
  IN_GESTIONE: "In progress",
  RISOLTO: "Resolved",
  ANNULLATO: "Cancelled",
};

export const ISSUE_STATUS_TONES: Record<IssueStatus, Tone> = {
  APERTO: "rosso",
  IN_GESTIONE: "giallo",
  RISOLTO: "verde",
  ANNULLATO: "grigio",
};

export const ACTIVITY_UPDATE_LABELS: Record<ActivityUpdateType, string> = {
  PARTENZA: "Departure",
  ARRIVO_IN_SITO: "Arrival on site",
  ATTIVITA_INIZIATA: "Work started",
  ATTIVITA_SOSPESA: "Work suspended",
  ATTIVITA_RIPRESA: "Work resumed",
  ATTIVITA_COMPLETATA: "Work completed",
  NOTA: "Operational note",
};

export const COMPLEXITY_LABELS: Record<Complexity, string> = {
  SEMPLICE: "Simple",
  MEDIA: "Medium",
  ALTA: "High",
};

export const CHECK_SEVERITY_LABELS: Record<CheckSeverity, string> = {
  BLOCCO: "Block",
  RISCHIO: "Risk",
  AVVISO: "Warning",
  INFORMAZIONE: "Information",
};

export const CHECK_SEVERITY_TONES: Record<CheckSeverity, Tone> = {
  BLOCCO: "rosso",
  RISCHIO: "giallo",
  AVVISO: "giallo",
  INFORMAZIONE: "blu",
};

export const INSTALLATION_TYPE_LABELS: Record<InstallationType, string> = {
  NUOVA: "New installation",
  SOSTITUZIONE: "Replacement",
};

export const WORK_AREA_LABELS: Record<WorkArea, string> = {
  INTERNA: "Indoor",
  ESTERNA: "Outdoor",
  MISTA: "Indoor and outdoor",
};

export const SITE_TYPE_LABELS: Record<SiteType, string> = {
  NUOVO: "New site",
  OPERATIVO: "Operating site",
};

export const HANDLING_COMPLEXITY_LABELS: Record<HandlingComplexity, string> = {
  LEGGERO: "Light",
  MEDIO: "Medium",
  PESANTE: "Heavy",
  MOLTO_PESANTE: "Very heavy",
};

export const FINAL_OUTCOME_LABELS: Record<FinalOutcome, string> = {
  COMPLETATA_REGOLARMENTE: "Completed as planned",
  COMPLETATA_CON_RISERVE: "Completed with reservations",
  PARZIALE: "Partially completed",
  NON_ESEGUITA: "Not carried out",
};

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  NUOVA_PROPOSTA: "New proposal",
  NUOVA_CONTROPROPOSTA: "New counterproposal",
  PROPOSTA_ACCETTATA: "Proposal accepted",
  PROPOSTA_RIFIUTATA: "Proposal rejected",
  SQUADRA_CAMBIATA: "Crew changed",
  DATA_CAMBIATA: "Date changed",
  GREEN_LIGHT_CONCESSA: "Execution confirmation (historical)",
  GREEN_LIGHT_FORZATA: "Force planning",
  FORZA_PLANNING: "Force planning",
  TEAM_INDISPONIBILE: "Crew unavailable",
  BLOCCO_READINESS: "Readiness block",
  PROBLEMA_APERTO: "Issue opened",
  PROBLEMA_RISOLTO: "Issue resolved",
  COMMESSA_IMMINENTE_NON_PRONTA: "Upcoming project not ready",
  SOVRAPPOSIZIONE_RILEVATA: "Overlap detected",
  CAPACITA_SQUADRA_MODIFICATA: "Crew capacity changed",
  PREPLANNING_ASSEGNATO: "Preplanning assigned",
  PREPLANNING_DA_CONFERMARE: "Preplanning to confirm",
  RITORNO_CREATO: "Return visit / snag created",
  AZIONE_RICHIESTA: "Action required",
  ACCESSO_NEGATO: "Unauthorised access",
  CLIENTE_IN_ATTESA: "Customer confirmation required",
  INSTALLATORE_ACCETTATO: "Installer accepted",
  INSTALLATORE_PROPOSTA: "Installer proposed a change",
  PIANIFICAZIONE_CONFERMATA: "Planning confirmed",
  PASSWORD_RESET_REQUESTED: "Password reset requested",
};

export const OPERATIONAL_OUTCOME_MESSAGES: Record<OperationalOutcome, string> = {
  PRONTA: "READY: the work can be carried out.",
  DA_VERIFICARE: "TO VERIFY: open Project check to see what is missing.",
  BLOCCATA: "BLOCKED: do not send the crew.",
  ATTESA_INSTALLATORE: "WAITING FOR THE INSTALLER.",
  ATTESA_AZIENDA: "WAITING FOR THE COMPANY.",
  CONFERMATA_SENZA_GREEN_LIGHT: "CONFIRMED, WITH REQUIREMENTS STILL OPEN.",
};

export const OPERATIONAL_OUTCOME_TONES: Record<OperationalOutcome, Tone> = {
  PRONTA: "verde",
  DA_VERIFICARE: "giallo",
  BLOCCATA: "rosso",
  ATTESA_INSTALLATORE: "blu",
  ATTESA_AZIENDA: "blu",
  CONFERMATA_SENZA_GREEN_LIGHT: "giallo",
};

/** Restituisce l'etichetta se presente, altrimenti una versione leggibile del codice. */
export function labelOf(
  map: Record<string, string>,
  value: string | null | undefined,
  fallback = "-",
): string {
  if (!value) return fallback;
  return map[value] ?? value.replaceAll("_", " ").toLowerCase();
}
