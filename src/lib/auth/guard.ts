/**
 * Guardie di accesso. Ogni pagina protetta e ogni server action passano da
 * qui: l'autorizzazione e' sempre verificata sul server.
 */
import { redirect } from "next/navigation";
import type { Role } from "@/lib/domain/enums";
import { isInstallerRole, isRole } from "@/lib/domain/enums";
import { can, type Permission } from "@/lib/domain/permissions";
import { PermissionError } from "@/lib/errors";
import { ensureDatabaseReady } from "@/lib/db";
import { readSession, type SessionUser } from "./session";

export type CurrentUser = Omit<SessionUser, "role"> & { role: Role };

export async function getCurrentUser(): Promise<CurrentUser | null> {
  await ensureDatabaseReady();
  const session = await readSession();
  if (!session) return null;
  if (!isRole(session.role)) return null;
  return { ...session, role: session.role };
}

/** Utente autenticato, altrimenti reindirizzamento al login. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * Utente autenticato e con password definitiva. Al primo accesso l'utente
 * viene indirizzato al cambio password obbligatorio.
 */
export async function requireReadyUser(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.mustChangePassword) redirect("/cambio-password");
  return user;
}

/** Pagina protetta da permesso: se manca si mostra la pagina 403. */
export async function requirePermission(
  permission: Permission,
): Promise<CurrentUser> {
  const user = await requireReadyUser();
  if (!can(user.role, permission)) redirect("/403");
  return user;
}

/** Variante per le server action: solleva un errore gestito. */
export async function requireActionUser(
  permission?: Permission,
): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new PermissionError("Your session has expired. Sign in again.");
  }
  if (user.mustChangePassword) {
    throw new PermissionError(
      "You must set a new personal password first.",
    );
  }
  if (permission && !can(user.role, permission)) {
    throw new PermissionError();
  }
  return user;
}

export function ensurePermission(user: CurrentUser, permission: Permission): void {
  if (!can(user.role, permission)) throw new PermissionError();
}

/**
 * Note #008: l'Installatore non muta dati operativi ufficiali.
 * Usare in aggiunta al permesso, per non dipendere solo dalla UI.
 */
export function denyInstallerOperationalWrite(user: CurrentUser): void {
  if (isInstallerRole(user.role)) {
    throw new PermissionError(
      "The Installer can only view records and send proposals or shared notes.",
    );
  }
}
