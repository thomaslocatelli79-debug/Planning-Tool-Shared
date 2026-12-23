/**
 * SQLite non supporta le liste scalari: competenze e tipologie prodotto sono
 * salvate come stringa unica separata da "|".
 */
const SEPARATOR = "|";

export function encodeList(values: readonly string[]): string {
  return values
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
    .join(SEPARATOR);
}

export function decodeList(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(SEPARATOR)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function parseListInput(value: string | null | undefined): string {
  if (!value) return "";
  // Accetta virgole, punti e virgola o separatore nativo.
  return encodeList(value.split(/[|,;]/));
}

export function listLabel(value: string | null | undefined, fallback = "-"): string {
  const items = decodeList(value);
  return items.length > 0 ? items.join(", ") : fallback;
}
