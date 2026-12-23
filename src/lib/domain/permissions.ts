/**
 * Autorizzazioni di dominio.
 *
 * Questa matrice e' l'unica fonte di verita' ed e' applicata SEMPRE lato
 * server (nelle server action e nelle pagine), non solo nascondendo pulsanti.
 */
import type { Role } from "./enums";
import { isInstallerRole } from "./enums";

export const PERMISSIONS = [
  "utenti.gestisci",
  "impostazioni.gestisci",
  "personalizzazione.gestisci",
  "fornitori.importa",
  "hs.revisiona",
  "audit.visualizza",
  "backup.gestisci",
  "fornitori.gestisci",
  "squadre.visualizza",
  "squadre.gestisci",
  "disponibilita.aggiorna",
  "commesse.visualizza",
  "commesse.crea",
  "commesse.modifica",
  "commesse.archivia",
  "commesse.duplica",
  "tecnici.modifica",
  "readiness.aggiorna",
  "readiness.riservata",
  "mezzi.gestisci",
  "proposta.invia",
  "proposta.rispondi",
  "proposta.valuta",
  "pianificazione.assegna_squadra",
  "pianificazione.modifica",
  "preplanning.crea",
  "preplanning.converti",
  "ritorni.gestisci",
  "greenlight.concedi",
  "greenlight.forza",
  "force_planning.esegui",
  "force_planning.configura",
  "override.conflitti",
  "problemi.crea",
  "problemi.gestisci",
  "avanzamento.aggiorna",
  "commenti.scrivi",
  "commenti.interni",
  "kpi.visualizza",
  "kpi.globali",
  "contatto_cliente.registra",
  "notifiche.proprie",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ALL: readonly Permission[] = PERMISSIONS;

const OPERATIONS_MANAGER_PERMISSIONS: readonly Permission[] = [
  "audit.visualizza",
  "fornitori.gestisci",
  "hs.revisiona",
  "squadre.visualizza",
  "squadre.gestisci",
  "disponibilita.aggiorna",
  "commesse.visualizza",
  "commesse.crea",
  "commesse.modifica",
  "commesse.archivia",
  "commesse.duplica",
  "tecnici.modifica",
  "readiness.aggiorna",
  "readiness.riservata",
  "mezzi.gestisci",
  "proposta.invia",
  "proposta.rispondi",
  "proposta.valuta",
  "pianificazione.assegna_squadra",
  "pianificazione.modifica",
  "preplanning.crea",
  "preplanning.converti",
  "ritorni.gestisci",
  "greenlight.concedi",
  "greenlight.forza",
  "force_planning.esegui",
  "force_planning.configura",
  "override.conflitti",
  "problemi.crea",
  "problemi.gestisci",
  "avanzamento.aggiorna",
  "commenti.scrivi",
  "commenti.interni",
  "kpi.visualizza",
  "kpi.globali",
  "contatto_cliente.registra",
  "notifiche.proprie",
];

const PLANNER_PERMISSIONS: readonly Permission[] = [
  "squadre.visualizza",
  "hs.revisiona",
  "commesse.visualizza",
  "commesse.crea",
  "commesse.modifica",
  "commesse.archivia",
  "commesse.duplica",
  "tecnici.modifica",
  "readiness.aggiorna",
  "readiness.riservata",
  "mezzi.gestisci",
  "proposta.invia",
  "proposta.valuta",
  "pianificazione.assegna_squadra",
  "pianificazione.modifica",
  "preplanning.crea",
  "preplanning.converti",
  "ritorni.gestisci",
  "greenlight.concedi",
  "problemi.crea",
  "problemi.gestisci",
  "avanzamento.aggiorna",
  "commenti.scrivi",
  "commenti.interni",
  "kpi.visualizza",
  "kpi.globali",
  "contatto_cliente.registra",
  "notifiche.proprie",
];

const HS_USER_PERMISSIONS: readonly Permission[] = [
  "commesse.visualizza",
  "hs.revisiona",
  "notifiche.proprie",
];

/**
 * Installatore: sola lettura operativa (Note #008).
 * Mutazioni ammesse: chat/note condivise e proposte di modifica.
 */
const INSTALLATORE_ADMIN_PERMISSIONS: readonly Permission[] = [
  "squadre.visualizza",
  "disponibilita.aggiorna",
  "commesse.visualizza",
  "proposta.rispondi",
  "commenti.scrivi",
  "kpi.visualizza",
  "notifiche.proprie",
];

/** Tecnico operativo: stessa sola lettura, senza KPI fornitore. */
const INSTALLATORE_USER_PERMISSIONS: readonly Permission[] = [
  "squadre.visualizza",
  "disponibilita.aggiorna",
  "commesse.visualizza",
  "proposta.rispondi",
  "commenti.scrivi",
  "notifiche.proprie",
];

const VIEWER_PERMISSIONS: readonly Permission[] = [
  "commesse.visualizza",
  "squadre.visualizza",
  "kpi.visualizza",
  "notifiche.proprie",
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  ADMIN: ALL,
  OPERATIONS_MANAGER: OPERATIONS_MANAGER_PERMISSIONS,
  PLANNER: PLANNER_PERMISSIONS,
  HS_USER: HS_USER_PERMISSIONS,
  INSTALLATORE: INSTALLATORE_ADMIN_PERMISSIONS,
  INSTALLATORE_ADMIN: INSTALLATORE_ADMIN_PERMISSIONS,
  INSTALLATORE_USER: INSTALLATORE_USER_PERMISSIONS,
  VIEWER: VIEWER_PERMISSIONS,
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function canAny(role: Role, permissions: Permission[]): boolean {
  return permissions.some((permission) => can(role, permission));
}

export type ScopedUser = {
  id: string;
  role: Role;
  supplierId: string | null;
};

export type ScopedProject = {
  supplierId: string | null;
  plannerId?: string | null;
};

/**
 * L'Installatore (tutti i sotto-ruoli) vede esclusivamente le commesse
 * assegnate al proprio fornitore. Gli altri ruoli azienda vedono tutto.
 */
export function canSeeProject(user: ScopedUser, project: ScopedProject): boolean {
  if (!isInstallerRole(user.role)) return true;
  if (!user.supplierId) return false;
  return project.supplierId === user.supplierId;
}

/** Filtro Prisma per limitare le commesse visibili al fornitore dell'utente. */
export function projectScopeFilter(user: ScopedUser): { supplierId?: string } {
  if (!isInstallerRole(user.role)) return {};
  return { supplierId: user.supplierId ?? "__nessun_fornitore__" };
}

/** Alias esplicito richiesto dal redesign multi-fornitore. */
export function buildSupplierWhereClause(user: ScopedUser): { supplierId?: string } {
  return projectScopeFilter(user);
}

export function canSeeTeam(
  user: ScopedUser,
  team: { supplierId: string },
): boolean {
  if (!isInstallerRole(user.role)) return true;
  if (!user.supplierId) return false;
  return team.supplierId === user.supplierId;
}

export function teamScopeFilter(user: ScopedUser): { supplierId?: string } {
  return projectScopeFilter(user);
}

export function canSeeInternalComments(role: Role): boolean {
  return can(role, "commenti.interni");
}

/** L'Installatore non puo' dichiarare che il cliente e' stato contattato. */
export function canRegisterCustomerContact(role: Role): boolean {
  return can(role, "contatto_cliente.registra");
}

export function isCompanyRole(role: Role): boolean {
  return (
    role === "ADMIN" ||
    role === "OPERATIONS_MANAGER" ||
    role === "PLANNER" ||
    role === "VIEWER"
  );
}

/** Mutazioni ammesse all'Installatore (tutto il resto è lettura). */
export const INSTALLER_MUTATION_PERMISSIONS: readonly Permission[] = [
  "proposta.rispondi",
  "commenti.scrivi",
  "notifiche.proprie",
  "disponibilita.aggiorna",
];

export function installerMayMutate(permission: Permission): boolean {
  return INSTALLER_MUTATION_PERMISSIONS.includes(permission);
}

/** Visibilità globale su tutti i fornitori (ruoli Azienda). */
export function hasGlobalVisibility(role: Role): boolean {
  return !isInstallerRole(role);
}
