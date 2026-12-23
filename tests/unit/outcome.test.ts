import { describe, expect, it } from "vitest";
import { computeOperationalOutcome, type OutcomeInput } from "@/lib/domain/outcome";
import { evaluateGreenLight, type LiftInput } from "@/lib/domain/greenlight";
import { computeReadiness, READINESS_TEMPLATE } from "@/lib/domain/readiness";
import type { ReadinessState } from "@/lib/domain/enums";

function readiness(overrides: Record<string, ReadinessState> = {}) {
  return computeReadiness(
    READINESS_TEMPLATE.map((template) => ({
      code: template.code,
      label: template.label,
      state: overrides[template.code] ?? "VERDE",
      isBlocking: template.isBlocking,
      responsibility: template.defaultResponsibility,
    })),
  );
}

function input(overrides: Partial<OutcomeInput> = {}): OutcomeInput {
  const summary = overrides.readiness ?? readiness();
  const lifts = overrides.lifts ?? [];
  return {
    status: "CONFERMATA",
    planningStatus: "CONFERMATA",
    greenLight: false,
    readiness: summary,
    lifts,
    evaluation: evaluateGreenLight({
      readiness: summary,
      planningStatus: overrides.planningStatus ?? "CONFERMATA",
      hasTeam: true,
      durationDays: 2,
      confirmedByCompany: true,
      confirmedBySupplier: true,
      lifts,
    }),
    blockingIssuesCount: 0,
    ...overrides,
  };
}

const pendingLift: LiftInput = {
  required: true,
  isBlocking: true,
  status: "RICHIESTO",
  type: "AUTOGRU",
  responsibility: "AZIENDA",
};

describe("computeOperationalOutcome", () => {
  it("PRONTA quando la Green Light e' concessa", () => {
    const result = computeOperationalOutcome(input({ greenLight: true }));

    expect(result.outcome).toBe("PRONTA");
    expect(result.tone).toBe("verde");
    expect(result.message).toContain("READY");
  });

  it("CONFERMATA, MA SENZA GREEN LIGHT quando manca la Green Light", () => {
    const result = computeOperationalOutcome(input());

    expect(result.outcome).toBe("CONFERMATA_SENZA_GREEN_LIGHT");
    expect(result.tone).toBe("giallo");
  });

  it("BLOCCATA con readiness bloccata", () => {
    const result = computeOperationalOutcome(
      input({ readiness: readiness({ AREA_LIBERA: "ROSSO" }) }),
    );

    expect(result.outcome).toBe("BLOCCATA");
    expect(result.tone).toBe("rosso");
    expect(result.missing.length).toBeGreaterThan(0);
  });

  it("BLOCCATA con mezzo obbligatorio non confermato, anche in Green Light", () => {
    const result = computeOperationalOutcome(
      input({ greenLight: true, lifts: [pendingLift] }),
    );

    expect(result.outcome).toBe("BLOCCATA");
  });

  it("BLOCCATA con un problema aperto che impatta la pianificazione", () => {
    const result = computeOperationalOutcome(
      input({ greenLight: true, blockingIssuesCount: 1 }),
    );

    expect(result.outcome).toBe("BLOCCATA");
  });

  it("prepianificazione (IN_PROPOSTA) non attende accettazione installatore", () => {
    const result = computeOperationalOutcome(
      input({ planningStatus: "IN_PROPOSTA", status: "PROPOSTA" }),
    );

    expect(result.outcome).toBe("DA_VERIFICARE");
    expect(result.outcome).not.toBe("ATTESA_INSTALLATORE");
  });

  it("IN ATTESA DELL'AZIENDA con controproposta pendente", () => {
    const result = computeOperationalOutcome(
      input({ planningStatus: "IN_CONTROPROPOSTA", status: "CONTROPROPOSTA" }),
    );

    expect(result.outcome).toBe("ATTESA_AZIENDA");
  });

  it("DA VERIFICARE quando non c'e' ancora pianificazione", () => {
    const result = computeOperationalOutcome(
      input({ planningStatus: "NON_PIANIFICATA", status: "PRONTA_PER_PROPOSTA" }),
    );

    expect(result.outcome).toBe("DA_VERIFICARE");
  });

  it("riquadro neutro per le commesse chiuse", () => {
    for (const status of ["COMPLETATA", "ANNULLATA", "ARCHIVIATA"] as const) {
      const result = computeOperationalOutcome(input({ status }));
      expect(result.isClosed).toBe(true);
      expect(result.tone).toBe("grigio");
      expect(result.missing).toHaveLength(0);
      expect(result.closedLabel).toBeTruthy();
    }
  });

  it("elenca le azioni mancanti con responsabile", () => {
    const result = computeOperationalOutcome(
      input({
        readiness: readiness({ CLIENTE_CONTATTATO: "GIALLO", OPERE_CIVILI: "ROSSO" }),
      }),
    );

    const codes = result.missing.map((m) => m.code);
    expect(codes).toContain("CLIENTE_NON_CONTATTATO");
    expect(codes).toContain("READINESS_OPERE_CIVILI");
    expect(result.missing.find((m) => m.code === "READINESS_OPERE_CIVILI")?.responsibility).toBe(
      "CLIENTE",
    );
  });
});
