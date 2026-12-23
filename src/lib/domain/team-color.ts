/**
 * Colori calendario delle squadre: generati in modo stabile dal codice, cosi'
 * la stessa squadra ha sempre lo stesso colore. Tinte scelte per garantire
 * contrasto sufficiente con testo bianco (WCAG AA).
 */
const TEAM_COLORS = [
  "#1d4ed8",
  "#0f766e",
  "#b45309",
  "#7e22ce",
  "#be123c",
  "#0369a1",
  "#4d7c0f",
  "#a16207",
  "#0e7490",
  "#9d174d",
];

export function teamColorFromCode(code: string): string {
  let hash = 0;
  for (const char of code) hash = (hash * 31 + char.charCodeAt(0)) % 100_000;
  return TEAM_COLORS[hash % TEAM_COLORS.length]!;
}
