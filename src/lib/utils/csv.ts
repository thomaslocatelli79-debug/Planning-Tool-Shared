/**
 * Generazione CSV semplice, compatibile con Excel italiano (separatore ";").
 */
const SEPARATOR = ";";

function escapeCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
  if (text.includes('"') || text.includes(SEPARATOR) || text.includes("\n")) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.join(SEPARATOR)];
  for (const row of rows) {
    lines.push(row.map(escapeCell).join(SEPARATOR));
  }
  // BOM: Excel riconosce subito la codifica UTF-8.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function csvResponse(fileName: string, content: string): Response {
  return new Response(content, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
