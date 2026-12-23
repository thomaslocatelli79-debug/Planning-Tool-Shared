/**
 * Helper di date e settimane. Tutte le date operative sono trattate a
 * granularita' di giorno: l'orario non e' significativo per la pianificazione.
 */
import {
  addDays,
  differenceInCalendarDays,
  endOfDay,
  endOfWeek,
  format,
  getISOWeek,
  getISOWeekYear,
  isAfter,
  isBefore,
  parseISO,
  startOfDay,
  startOfWeek,
} from "date-fns";
import { enGB } from "date-fns/locale";

export const WEEK_OPTIONS = { weekStartsOn: 1 as const, locale: enGB };

export function toDay(value: Date | string): Date {
  return startOfDay(typeof value === "string" ? parseISO(value) : value);
}

export function dayEnd(value: Date | string): Date {
  return endOfDay(typeof value === "string" ? parseISO(value) : value);
}

/** Sovrapposizione tra due intervalli inclusivi, valutata sui giorni. */
export function rangesOverlap(
  aStart: Date | string,
  aEnd: Date | string,
  bStart: Date | string,
  bEnd: Date | string,
): boolean {
  const a1 = toDay(aStart).getTime();
  const a2 = toDay(aEnd).getTime();
  const b1 = toDay(bStart).getTime();
  const b2 = toDay(bEnd).getTime();
  return a1 <= b2 && b1 <= a2;
}

/** Vero se i due intervalli coincidono esattamente. */
export function rangesIdentical(
  aStart: Date | string,
  aEnd: Date | string,
  bStart: Date | string,
  bEnd: Date | string,
): boolean {
  return (
    toDay(aStart).getTime() === toDay(bStart).getTime() &&
    toDay(aEnd).getTime() === toDay(bEnd).getTime()
  );
}

/** Numero di giorni inclusivi coperti dall'intervallo. */
export function inclusiveDays(start: Date | string, end: Date | string): number {
  return differenceInCalendarDays(toDay(end), toDay(start)) + 1;
}

export function daysBetween(a: Date | string, b: Date | string): number {
  return differenceInCalendarDays(toDay(b), toDay(a));
}

export function isBeforeDay(a: Date | string, b: Date | string): boolean {
  return isBefore(toDay(a), toDay(b));
}

export function isAfterDay(a: Date | string, b: Date | string): boolean {
  return isAfter(toDay(a), toDay(b));
}

/** Chiave settimana ISO, formato "2026-W23". */
export function weekKey(value: Date | string): string {
  const d = toDay(value);
  return `${getISOWeekYear(d)}-W${String(getISOWeek(d)).padStart(2, "0")}`;
}

export function weekStart(value: Date | string): Date {
  return startOfWeek(toDay(value), WEEK_OPTIONS);
}

export function weekEnd(value: Date | string): Date {
  return endOfWeek(toDay(value), WEEK_OPTIONS);
}

/** Elenco di giorni consecutivi a partire da una data. */
export function dayRange(start: Date | string, count: number): Date[] {
  const first = toDay(start);
  return Array.from({ length: count }, (_, i) => addDays(first, i));
}

/** Elenco di N settimane consecutive con etichette pronte per la UI. */
export function weekList(from: Date | string, count: number) {
  const first = weekStart(from);
  return Array.from({ length: count }, (_, i) => {
    const start = addDays(first, i * 7);
    const end = addDays(start, 6);
    return {
      key: weekKey(start),
      start,
      end,
      label: `Wk ${getISOWeek(start)}`,
      rangeLabel: `${format(start, "d MMM", { locale: enGB })} - ${format(end, "d MMM yyyy", { locale: enGB })}`,
    };
  });
}

export function formatDay(value: Date | string | null | undefined): string {
  if (!value) return "-";
  return format(toDay(value), "dd/MM/yyyy");
}

export function formatDayLong(value: Date | string | null | undefined): string {
  if (!value) return "-";
  return format(toDay(value), "EEEE d MMMM yyyy", { locale: enGB });
}

export function formatDayShort(value: Date | string | null | undefined): string {
  if (!value) return "-";
  return format(toDay(value), "d MMM", { locale: enGB });
}

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "-";
  const d = typeof value === "string" ? parseISO(value) : value;
  return format(d, "dd/MM/yyyy HH:mm");
}

/** Intervallo leggibile: "12/05/2026 - 14/05/2026" oppure singolo giorno. */
export function formatRange(
  start: Date | string | null | undefined,
  end: Date | string | null | undefined,
): string {
  if (!start && !end) return "To be defined";
  if (start && end) {
    if (toDay(start).getTime() === toDay(end).getTime()) return formatDay(start);
    return `${formatDay(start)} - ${formatDay(end)}`;
  }
  return formatDay(start ?? end);
}

/** Converte un valore di input date HTML in Date, oppure null. */
export function parseDateInput(value: FormDataEntryValue | null | undefined): Date | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const parsed = parseISO(value);
  return Number.isNaN(parsed.getTime()) ? null : startOfDay(parsed);
}

/** Valore per input type="date". */
export function toDateInputValue(value: Date | string | null | undefined): string {
  if (!value) return "";
  return format(toDay(value), "yyyy-MM-dd");
}

export { addDays, format };
