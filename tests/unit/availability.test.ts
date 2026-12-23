import { describe, expect, it } from "vitest";
import {
  daysBetween,
  inclusiveDays,
  isAfterDay,
  isBeforeDay,
  rangesIdentical,
  rangesOverlap,
  weekKey,
  weekList,
  weekStart,
} from "@/lib/utils/dates";
import { estimateLogistics, macroAreaOfProvince, regionOfProvince } from "@/lib/domain/geo";

/** Data locale: la pianificazione ragiona per giorni, non per istanti UTC. */
function day(iso: string): Date {
  const [year, month, date] = iso.split("-").map(Number);
  return new Date(year!, month! - 1, date!);
}

describe("sovrapposizioni di periodo", () => {
  it("rileva la sovrapposizione parziale e totale", () => {
    expect(
      rangesOverlap(day("2026-06-08"), day("2026-06-10"), day("2026-06-10"), day("2026-06-12")),
    ).toBe(true);
    expect(
      rangesOverlap(day("2026-06-08"), day("2026-06-10"), day("2026-06-08"), day("2026-06-10")),
    ).toBe(true);
  });

  it("non segnala sovrapposizione tra periodi consecutivi", () => {
    expect(
      rangesOverlap(day("2026-06-08"), day("2026-06-10"), day("2026-06-11"), day("2026-06-12")),
    ).toBe(false);
  });

  it("distingue i periodi identici", () => {
    expect(
      rangesIdentical(day("2026-06-08"), day("2026-06-10"), day("2026-06-08"), day("2026-06-10")),
    ).toBe(true);
    expect(
      rangesIdentical(day("2026-06-08"), day("2026-06-10"), day("2026-06-08"), day("2026-06-11")),
    ).toBe(false);
  });

  it("ignora l'orario: conta solo il giorno", () => {
    // Fine lavoro alle 17:45 dell'8 e inizio alle 8:15 del 9: nessun conflitto.
    expect(
      rangesOverlap(
        new Date(2026, 5, 7, 9, 0),
        new Date(2026, 5, 8, 17, 45),
        new Date(2026, 5, 9, 8, 15),
        new Date(2026, 5, 10, 16, 0),
      ),
    ).toBe(false);
    // Stesso giorno con orari diversi: resta un conflitto.
    expect(
      rangesOverlap(
        new Date(2026, 5, 9, 6, 0),
        new Date(2026, 5, 9, 12, 0),
        new Date(2026, 5, 9, 14, 0),
        new Date(2026, 5, 9, 20, 0),
      ),
    ).toBe(true);
  });
});

describe("durate e confronti", () => {
  it("conta i giorni in modo inclusivo", () => {
    expect(inclusiveDays(day("2026-06-08"), day("2026-06-08"))).toBe(1);
    expect(inclusiveDays(day("2026-06-08"), day("2026-06-10"))).toBe(3);
  });

  it("calcola la distanza tra due giorni", () => {
    expect(daysBetween(day("2026-06-08"), day("2026-06-11"))).toBe(3);
    expect(daysBetween(day("2026-06-11"), day("2026-06-08"))).toBe(-3);
  });

  it("confronta le date a livello di giorno", () => {
    expect(isBeforeDay(day("2026-06-08"), day("2026-06-09"))).toBe(true);
    expect(isAfterDay(day("2026-06-10"), day("2026-06-09"))).toBe(true);
    expect(isBeforeDay(day("2026-06-09"), day("2026-06-09"))).toBe(false);
  });
});

describe("settimane", () => {
  it("la settimana inizia il lunedi'", () => {
    // 14 giugno 2026 e' una domenica: la settimana parte dall'8.
    expect(weekStart(day("2026-06-14")).getDate()).toBe(8);
  });

  it("la chiave settimana e' stabile per tutti i giorni della stessa settimana", () => {
    const monday = weekKey(day("2026-06-08"));
    expect(weekKey(day("2026-06-11"))).toBe(monday);
    expect(weekKey(day("2026-06-14"))).toBe(monday);
    expect(weekKey(day("2026-06-15"))).not.toBe(monday);
    expect(monday).toMatch(/^\d{4}-W\d{2}$/);
  });

  it("weekList produce settimane consecutive con etichette", () => {
    const weeks = weekList(day("2026-06-10"), 4);

    expect(weeks).toHaveLength(4);
    expect(weeks[0]?.start.getDate()).toBe(8);
    expect(weeks[1]?.start.getDate()).toBe(15);
    expect(new Set(weeks.map((w) => w.key)).size).toBe(4);
    expect(weeks[0]?.label).toContain("Wk");
  });
});

describe("stima logistica", () => {
  it("associa provincia, regione e macro-area", () => {
    expect(regionOfProvince("MI")).toBe("Lombardia");
    expect(macroAreaOfProvince("MI")).toBe("NORD");
    expect(macroAreaOfProvince("RM")).toBe("CENTRO");
    expect(macroAreaOfProvince("NA")).toBe("SUD");
    expect(macroAreaOfProvince("PA")).toBe("ISOLE");
    expect(regionOfProvince("XX")).toBeNull();
  });

  it("applica i livelli di costo previsti", () => {
    expect(estimateLogistics("MI", "MI").level).toBe("MINIMO");
    expect(estimateLogistics("MI", "BG").level).toBe("BASSO");
    expect(estimateLogistics("MI", "VR").level).toBe("MEDIO");
    expect(estimateLogistics("MI", "FI").level).toBe("ALTO");
    expect(estimateLogistics("MI", "PA").level).toBe("MOLTO_ALTO");
    expect(estimateLogistics("NA", "PA").level).toBe("MOLTO_ALTO");
  });

  it("dichiara sempre che si tratta di una stima", () => {
    const estimate = estimateLogistics("MI", "FI");
    expect(estimate.isEstimate).toBe(true);
    expect(estimate.estimatedKmRange).toBeTruthy();
    expect(estimate.penalty).toBeGreaterThan(0);
  });

  it("con province sconosciute restituisce livello non stimabile", () => {
    const estimate = estimateLogistics(null, "MI");
    expect(estimate.level).toBe("SCONOSCIUTO");
  });
});
