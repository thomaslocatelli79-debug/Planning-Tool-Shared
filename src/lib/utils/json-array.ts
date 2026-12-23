/**
 * Array JSON su SQLite: Prisma `Json` restituisce valori già parsati,
 * ma in lettura accettiamo anche la stringa legacy `"[]"` per compatibilità.
 */

export function asStringArray(raw: unknown): string[] {
  if (raw == null) return [];
  if (Array.isArray(raw)) {
    return raw.filter((x): x is string => typeof x === "string");
  }
  if (typeof raw !== "string") return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === "string");
  } catch {
    return [];
  }
}

export function uniqueJsonStringArray(values: readonly string[]): string[] {
  return [...new Set(values)];
}
