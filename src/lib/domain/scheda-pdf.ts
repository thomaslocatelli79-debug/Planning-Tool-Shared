/**
 * Helper Scheda Operativa PDF: sanitizzazione filename e visibilita' campi.
 */
import { canSeeInternalComments } from "@/lib/domain/permissions";
import type { Role } from "@/lib/domain/enums";
import { isInstallerRole } from "@/lib/domain/enums";
/** Rimuove caratteri pericolosi dal codice progetto per il nome file. */
export function sanitizeSchedaPdfFilenamePart(raw: string): string {
  const cleaned = raw
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[_\.]+|[_\.]+$/g, "")
    .slice(0, 80);
  return cleaned || "COMMESSA";
}

function isoDay(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function buildSchedaPdfFilename(
  projectCode: string,
  date: Date = new Date(),
): string {
  const code = sanitizeSchedaPdfFilenamePart(projectCode);
  return `SchedaOperativa_${code}_${isoDay(date)}.pdf`;
}

/** Installatore: niente commenti interni / campi riservati azienda. */
export function installerCannotSeeInternalFields(role: string): boolean {
  return isInstallerRole(role as Role) || !canSeeInternalComments(role as Role);
}

export function schedaPdfAllowsInternalNotes(role: string): boolean {
  return !installerCannotSeeInternalFields(role);
}
