import { describe, expect, it } from "vitest";
import {
  READINESS_TEMPLATE,
  canSetReadinessState,
  computeReadiness,
  isRestrictedReadinessCode,
  type ReadinessItemInput,
} from "@/lib/domain/readiness";

function items(
  overrides: Record<string, Partial<ReadinessItemInput>> = {},
  baseState: ReadinessItemInput["state"] = "VERDE",
): ReadinessItemInput[] {
  return READINESS_TEMPLATE.map((template) => ({
    code: template.code,
    label: template.label,
    state: baseState,
    isBlocking: template.isBlocking,
    responsibility: template.defaultResponsibility,
    ...overrides[template.code],
  }));
}

describe("computeReadiness", () => {
  it("segnala PRONTA quando tutte le voci applicabili sono verdi", () => {
    const summary = computeReadiness(items());

    expect(summary.percent).toBe(100);
    expect(summary.overall).toBe("PRONTA");
    expect(summary.blockingOpenCount).toBe(0);
    expect(summary.customerContacted).toBe(true);
    expect(summary.dateAgreed).toBe(true);
    expect(summary.allBlockingGreen).toBe(true);
  });

  it("esclude dal calcolo le voci non applicabili (GRIGIO)", () => {
    const summary = computeReadiness(
      items({ MATERIALE_IN_SITO: { state: "GRIGIO" } }),
    );

    expect(summary.applicableCount).toBe(READINESS_TEMPLATE.length - 1);
    expect(summary.percent).toBe(100);
    expect(summary.overall).toBe("PRONTA");
  });

  it("una voce rossa bloccante porta lo stato a BLOCCATA", () => {
    const summary = computeReadiness(items({ OPERE_CIVILI: { state: "ROSSO" } }));

    expect(summary.overall).toBe("BLOCCATA");
    expect(summary.blockingOpenCount).toBe(1);
    expect(summary.blockingOpen[0]?.code).toBe("OPERE_CIVILI");
    expect(summary.allBlockingGreen).toBe(false);
  });

  it("una voce gialla bloccante porta lo stato a DA_VERIFICARE", () => {
    const summary = computeReadiness(
      items({ MATERIALE_VERIFICATO: { state: "GIALLO" } }),
    );

    expect(summary.overall).toBe("DA_VERIFICARE");
    expect(summary.blockingOpenCount).toBe(1);
    expect(summary.percent).toBeLessThan(100);
  });

  it("una voce gialla non bloccante non genera blocchi", () => {
    const summary = computeReadiness(items({ STOCCAGGIO: { state: "GIALLO" } }));

    expect(summary.blockingOpenCount).toBe(0);
    expect(summary.overall).toBe("DA_VERIFICARE");
  });

  it("riconosce contatto cliente e data concordata mancanti", () => {
    const summary = computeReadiness(
      items(
        {
          CLIENTE_CONTATTATO: { state: "GIALLO" },
          DATA_CONCORDATA: { state: "GIALLO" },
        },
        "VERDE",
      ),
    );

    expect(summary.customerContacted).toBe(false);
    expect(summary.dateAgreed).toBe(false);
  });

  it("una checklist vuota non e' avviata", () => {
    const summary = computeReadiness([]);

    expect(summary.overall).toBe("NON_AVVIATA");
    expect(summary.percent).toBe(0);
  });

  it("calcola la percentuale sulle sole voci applicabili", () => {
    const rows: ReadinessItemInput[] = [
      { code: "A", state: "VERDE", isBlocking: false, responsibility: "AZIENDA" },
      { code: "B", state: "GIALLO", isBlocking: false, responsibility: "AZIENDA" },
      { code: "C", state: "GRIGIO", isBlocking: false, responsibility: "AZIENDA" },
      { code: "D", state: "VERDE", isBlocking: false, responsibility: "AZIENDA" },
    ];

    expect(computeReadiness(rows).percent).toBe(67);
  });
});

describe("voci riservate all'Azienda", () => {
  it("riconosce le due voci riservate", () => {
    expect(isRestrictedReadinessCode("CLIENTE_CONTATTATO")).toBe(true);
    expect(isRestrictedReadinessCode("DATA_CONCORDATA")).toBe(true);
    expect(isRestrictedReadinessCode("MATERIALE_DISPONIBILE")).toBe(false);
  });

  it("solo Planner, Operations e Admin portano a verde le voci riservate", () => {
    expect(canSetReadinessState("PLANNER", "CLIENTE_CONTATTATO", "VERDE")).toBe(true);
    expect(canSetReadinessState("OPERATIONS_MANAGER", "DATA_CONCORDATA", "VERDE")).toBe(true);
    expect(canSetReadinessState("ADMIN", "CLIENTE_CONTATTATO", "VERDE")).toBe(true);
    expect(canSetReadinessState("INSTALLATORE", "CLIENTE_CONTATTATO", "VERDE")).toBe(false);
    expect(canSetReadinessState("INSTALLATORE", "DATA_CONCORDATA", "GIALLO")).toBe(false);
  });

  it("l'Installatore aggiorna le voci ordinarie e il Viewer nulla", () => {
    expect(canSetReadinessState("INSTALLATORE", "HSE_APPROVATA", "VERDE")).toBe(true);
    expect(canSetReadinessState("VIEWER", "HSE_APPROVATA", "VERDE")).toBe(false);
  });
});

describe("template readiness", () => {
  it("contiene le 20 voci standard con codici univoci", () => {
    expect(READINESS_TEMPLATE).toHaveLength(20);
    const codes = new Set(READINESS_TEMPLATE.map((item) => item.code));
    expect(codes.size).toBe(20);
  });
});
