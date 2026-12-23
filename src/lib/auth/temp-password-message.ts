/** Prefisso messaggio ActionResult per mostrare la password temporanea in UI. */
export const TEMP_PASSWORD_PREFIX = "TEMP_PASSWORD::";

export function formatTempPasswordMessage(
  password: string,
  userLabel: string,
): string {
  return `${TEMP_PASSWORD_PREFIX}${password}::${userLabel}`;
}

export function parseTempPasswordMessage(
  message: string,
): { password: string; userLabel: string } | null {
  if (!message.startsWith(TEMP_PASSWORD_PREFIX)) return null;
  const rest = message.slice(TEMP_PASSWORD_PREFIX.length);
  const sep = rest.indexOf("::");
  if (sep <= 0) return null;
  const password = rest.slice(0, sep);
  const userLabel = rest.slice(sep + 2) || "user";
  if (!password) return null;
  return { password, userLabel };
}
