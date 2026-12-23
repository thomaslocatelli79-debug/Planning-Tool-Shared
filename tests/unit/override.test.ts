import { describe, expect, it } from "vitest";
import { evaluateOverride, OVERRIDE_REASON_MIN_LENGTH } from "@/lib/domain/override";
import type { Check } from "@/lib/domain/conflicts";

const blocco: Check = {
  code: "DATA_PRIMA_DI_PRIMA_DATA_UTILE",
  severity: "BLOCCO",
  title: "Data anteriore alla prima data utile",
  detail: "Vincolo contrattuale.",
};

const secondoBlocco: Check = {
  code: "DATA_OLTRE_ULTIMA_DATA",
  severity: "BLOCCO",
  title: "Data successiva all'ultima data accettabile",
  detail: "Vincolo contrattuale.",
};

const capacitaFisica: Check = {
  code: "SQUADRA_NON_DISPONIBILE",
  severity: "BLOCCO",
  title: "Squadra dichiarata non disponibile",
  detail: "Indisponibilita' in ferie.",
};

const rischio: Check = {
  code: "TECNICI_INSUFFICIENTI",
  severity: "RISCHIO",
  title: "Tecnici richiesti superiori a quelli disponibili",
  detail: "Richiesti 4 tecnici, disponibili 3.",
};

const motivazione = "Il cliente ha confermato al telefono, procediamo comunque.";

describe("evaluateOverride", () => {
  it("senza blocchi non serve override", () => {
    const decision = evaluateOverride({
      checks: [rischio],
      role: "PLANNER",
      reason: null,
    });

    expect(decision.outcome).toBe("NESSUN_BLOCCO");
    expect(decision.overridden).toBe(false);
  });

  it("Planner, Installatore e Viewer non possono forzare", () => {
    for (const role of ["PLANNER", "INSTALLATORE", "VIEWER"] as const) {
      const decision = evaluateOverride({ checks: [blocco], role, reason: motivazione });

      expect(decision.outcome, role).toBe("NEGATO_PERMESSO");
      expect(decision.overridden).toBe(false);
      if (decision.outcome === "NEGATO_PERMESSO") {
        expect(decision.message).toContain("1 blocks");
        expect(decision.message).toContain("Data anteriore");
      }
    }
  });

  it("Operations Manager e Admin forzano con motivazione", () => {
    for (const role of ["OPERATIONS_MANAGER", "ADMIN"] as const) {
      const decision = evaluateOverride({
        checks: [blocco, secondoBlocco, rischio],
        role,
        reason: motivazione,
      });

      expect(decision.outcome, role).toBe("CONSENTITO");
      expect(decision.overridden).toBe(true);
      if (decision.outcome === "CONSENTITO") {
        expect(decision.reason).toBe(motivazione);
        expect(decision.blockedCodes).toEqual([
          "DATA_PRIMA_DI_PRIMA_DATA_UTILE",
          "DATA_OLTRE_ULTIMA_DATA",
        ]);
      }
    }
  });

  it("la motivazione e' obbligatoria e non puo' essere generica", () => {
    for (const reason of [null, undefined, "", "   ", "ok", "urgente"]) {
      const decision = evaluateOverride({
        checks: [blocco],
        role: "ADMIN",
        reason,
      });

      expect(decision.outcome, String(reason)).toBe("MOTIVAZIONE_MANCANTE");
      expect(decision.overridden).toBe(false);
      if (decision.outcome === "MOTIVAZIONE_MANCANTE") {
        expect(decision.message).toContain(String(OVERRIDE_REASON_MIN_LENGTH));
      }
    }
  });

  it("la motivazione viene normalizzata dagli spazi", () => {
    const decision = evaluateOverride({
      checks: [blocco],
      role: "ADMIN",
      reason: `   ${motivazione}   `,
    });

    expect(decision.outcome).toBe("CONSENTITO");
    if (decision.outcome === "CONSENTITO") {
      expect(decision.reason).toBe(motivazione);
    }
  });

  it("elenca tutti i blocchi nel messaggio di rifiuto", () => {
    const decision = evaluateOverride({
      checks: [blocco, secondoBlocco],
      role: "PLANNER",
      reason: null,
    });

    if (decision.outcome === "NEGATO_PERMESSO") {
      expect(decision.message).toContain("2 blocks");
      expect(decision.message).toContain("ultima data");
      expect(decision.blockedCodes).toHaveLength(2);
    } else {
      throw new Error("atteso NEGATO_PERMESSO");
    }
  });

  it("non consente override di conflitti fisici di capacita'", () => {
    const decision = evaluateOverride({
      checks: [capacitaFisica],
      role: "ADMIN",
      reason: motivazione,
    });
    expect(decision.outcome).toBe("NEGATO_PERMESSO");
    expect(decision.overridden).toBe(false);
    if (decision.outcome === "NEGATO_PERMESSO") {
      expect(decision.message).toContain("real capacity conflict");
    }
  });
});
