import { describe, expect, it } from "vitest";
import {
  canForceGreenLight,
  canGrantGreenLight,
  decideGreenLight,
  evaluateGreenLight,
  isLiftSatisfied,
  unresolvedBlockingLifts,
  type GreenLightInput,
  type LiftInput,
} from "@/lib/domain/greenlight";
import { computeReadiness, READINESS_TEMPLATE } from "@/lib/domain/readiness";

function readySummary(overrides: Record<string, "VERDE" | "GIALLO" | "ROSSO" | "GRIGIO"> = {}) {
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

function input(overrides: Partial<GreenLightInput> = {}): GreenLightInput {
  return {
    readiness: readySummary(),
    planningStatus: "CONFERMATA",
    hasTeam: true,
    durationDays: 3,
    confirmedByCompany: true,
    confirmedBySupplier: true,
    lifts: [],
    ...overrides,
  };
}

const confirmedLift: LiftInput = {
  required: true,
  isBlocking: true,
  status: "CONFERMATO",
  type: "PLE",
  responsibility: "INSTALLATORE",
};

describe("evaluateGreenLight", () => {
  it("concede la Green Light quando tutte le condizioni sono soddisfatte", () => {
    const result = evaluateGreenLight(input());

    expect(result.canGrant).toBe(true);
    expect(result.missing).toHaveLength(0);
  });

  it("blocca se il cliente non e' stato contattato", () => {
    const result = evaluateGreenLight(
      input({ readiness: readySummary({ CLIENTE_CONTATTATO: "GIALLO" }) }),
    );

    expect(result.canGrant).toBe(false);
    expect(result.missing.map((m) => m.code)).toContain("CLIENTE_NON_CONTATTATO");
  });

  it("blocca se la data non e' concordata", () => {
    const result = evaluateGreenLight(
      input({ readiness: readySummary({ DATA_CONCORDATA: "GIALLO" }) }),
    );

    expect(result.canGrant).toBe(false);
    expect(result.missing.map((m) => m.code)).toContain("DATA_NON_CONCORDATA");
  });

  it("blocca se manca la squadra o la durata", () => {
    expect(evaluateGreenLight(input({ hasTeam: false })).canGrant).toBe(false);
    expect(evaluateGreenLight(input({ durationDays: null })).canGrant).toBe(false);
    expect(evaluateGreenLight(input({ durationDays: 0 })).canGrant).toBe(false);
  });

  it("non richiede accettazione installatore; richiede conferma Azienda", () => {
    const senzaInstallatore = evaluateGreenLight(input({ confirmedBySupplier: false }));
    expect(senzaInstallatore.canGrant).toBe(true);
    expect(senzaInstallatore.missing.map((m) => m.code)).not.toContain(
      "CONFERMA_INSTALLATORE_MANCANTE",
    );

    const senzaAzienda = evaluateGreenLight(input({ confirmedByCompany: false }));
    expect(senzaAzienda.missing.map((m) => m.code)).toContain("CONFERMA_AZIENDA_MANCANTE");
  });

  it("blocca se la pianificazione non e' confermata", () => {
    const result = evaluateGreenLight(input({ planningStatus: "IN_PROPOSTA" }));
    expect(result.canGrant).toBe(false);
  });

  it("blocca se un mezzo obbligatorio non e' confermato e indica il responsabile", () => {
    const result = evaluateGreenLight(
      input({
        lifts: [
          {
            required: true,
            isBlocking: true,
            status: "RICHIESTO",
            type: "AUTOGRU",
            responsibility: "AZIENDA",
          },
        ],
      }),
    );

    expect(result.canGrant).toBe(false);
    const missing = result.missing.find((m) => m.code === "MEZZO_NON_CONFERMATO");
    expect(missing?.responsibility).toBe("AZIENDA");
  });

  it("un mezzo confermato non blocca", () => {
    expect(evaluateGreenLight(input({ lifts: [confirmedLift] })).canGrant).toBe(true);
  });

  it("elenca le voci bloccanti aperte come azioni mancanti", () => {
    const result = evaluateGreenLight(
      input({ readiness: readySummary({ AREA_LIBERA: "ROSSO" }) }),
    );

    expect(result.missing.map((m) => m.code)).toContain("READINESS_AREA_LIBERA");
    expect(result.missing.find((m) => m.code === "READINESS_AREA_LIBERA")?.responsibility).toBe(
      "CLIENTE",
    );
  });
});

describe("mezzi di sollevamento", () => {
  it("considera soddisfatti i mezzi non richiesti o non bloccanti", () => {
    expect(isLiftSatisfied({ ...confirmedLift, required: false, status: "DA_DEFINIRE" })).toBe(
      true,
    );
    expect(isLiftSatisfied({ ...confirmedLift, isBlocking: false, status: "RICHIESTO" })).toBe(
      true,
    );
  });

  it("accetta anche il mezzo gia' presente in sito", () => {
    expect(isLiftSatisfied({ ...confirmedLift, status: "PRESENTE_IN_SITO" })).toBe(true);
    expect(isLiftSatisfied({ ...confirmedLift, status: "PRENOTATO" })).toBe(false);
  });

  it("elenca soltanto i mezzi obbligatori non risolti", () => {
    const lifts: LiftInput[] = [
      confirmedLift,
      { ...confirmedLift, status: "NON_DISPONIBILE", type: "MULETTO" },
    ];
    expect(unresolvedBlockingLifts(lifts)).toHaveLength(1);
  });
});

describe("decideGreenLight", () => {
  const blocked = evaluateGreenLight(
    input({ readiness: readySummary({ AREA_LIBERA: "ROSSO" }) }),
  );
  const ok = evaluateGreenLight(input());

  it("permette la concessione ordinaria ai ruoli autorizzati", () => {
    expect(canGrantGreenLight("PLANNER")).toBe(true);
    expect(canGrantGreenLight("INSTALLATORE")).toBe(false);
    expect(canGrantGreenLight("VIEWER")).toBe(false);

    const decision = decideGreenLight({ role: "PLANNER", evaluation: ok, force: false });
    expect(decision).toEqual({ allowed: true, forced: false });
  });

  it("nega la concessione all'Installatore", () => {
    const decision = decideGreenLight({ role: "INSTALLATORE", evaluation: ok, force: false });
    expect(decision.allowed).toBe(false);
  });

  it("nega la concessione ordinaria se restano prerequisiti", () => {
    const decision = decideGreenLight({ role: "PLANNER", evaluation: blocked, force: false });
    expect(decision.allowed).toBe(false);
  });

  it("solo Operations e Admin possono forzare", () => {
    expect(canForceGreenLight("OPERATIONS_MANAGER")).toBe(true);
    expect(canForceGreenLight("PLANNER")).toBe(false);

    const planner = decideGreenLight({
      role: "PLANNER",
      evaluation: blocked,
      force: true,
      reason: "Motivazione sufficientemente lunga",
    });
    expect(planner.allowed).toBe(false);
  });

  it("la forzatura richiede una motivazione di almeno 10 caratteri", () => {
    const corta = decideGreenLight({
      role: "OPERATIONS_MANAGER",
      evaluation: blocked,
      force: true,
      reason: "urgente",
    });
    expect(corta.allowed).toBe(false);

    const valida = decideGreenLight({
      role: "OPERATIONS_MANAGER",
      evaluation: blocked,
      force: true,
      reason: "Cliente conferma area libera per iscritto",
    });
    expect(valida).toEqual({ allowed: true, forced: true });
  });
});
