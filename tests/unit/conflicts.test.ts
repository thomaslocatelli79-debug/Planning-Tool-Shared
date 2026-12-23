import { describe, expect, it } from "vitest";
import {
  countBySeverity,
  hasBlockingChecks,
  runPlanningChecks,
  type CheckContext,
} from "@/lib/domain/conflicts";
import { computeReadiness, READINESS_TEMPLATE } from "@/lib/domain/readiness";
import type { ReadinessState } from "@/lib/domain/enums";

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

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

function readinessItems(overrides: Record<string, ReadinessState> = {}) {
  return READINESS_TEMPLATE.map((template) => ({
    code: template.code,
    label: template.label,
    state: overrides[template.code] ?? "VERDE",
    isBlocking: template.isBlocking,
  }));
}

function context(overrides: Partial<CheckContext> = {}): CheckContext {
  return {
    candidate: {
      teamId: "team-1",
      startDate: day("2026-06-08"),
      endDate: day("2026-06-10"),
      technicians: 2,
      durationDays: 3,
    },
    project: {
      id: "p-1",
      code: "COM-001",
      priority: "NORMALE",
      status: "CONFERMATA",
      planningStatus: "CONFERMATA",
      greenLight: false,
      earliestDate: day("2026-06-01"),
      latestDate: day("2026-06-30"),
      province: "MI",
      macroArea: "NORD",
      city: "Milano",
    },
    team: {
      id: "team-1",
      code: "SQ1",
      name: "Squadra Nord 1",
      defaultTechnicians: 3,
      isActive: true,
      province: "MI",
      macroArea: "NORD",
    },
    readiness: readiness(),
    readinessItems: readinessItems(),
    lifts: [],
    availabilities: [
      {
        startDate: day("2026-06-08"),
        endDate: day("2026-06-14"),
        status: "DISPONIBILE",
        technicians: 3,
      },
    ],
    otherAssignments: [],
    ...overrides,
  };
}

const codes = (ctx: CheckContext) => runPlanningChecks(ctx).map((check) => check.code);

describe("runPlanningChecks", () => {
  it("non segnala blocchi quando tutto e' coerente", () => {
    const checks = runPlanningChecks(context());
    expect(hasBlockingChecks(checks)).toBe(false);
  });

  it("rileva la doppia assegnazione sulle stesse date", () => {
    const result = codes(
      context({
        otherAssignments: [
          {
            projectId: "p-2",
            projectCode: "COM-002",
            projectCity: "Segrate",
            projectProvince: "MI",
            teamId: "team-1",
            startDate: day("2026-06-08"),
            endDate: day("2026-06-10"),
          },
        ],
      }),
    );

    expect(result).toContain("DOPPIA_ASSEGNAZIONE");
  });

  it("rileva la sovrapposizione parziale", () => {
    const result = codes(
      context({
        otherAssignments: [
          {
            projectId: "p-2",
            projectCode: "COM-002",
            projectCity: "Segrate",
            projectProvince: "MI",
            teamId: "team-1",
            startDate: day("2026-06-10"),
            endDate: day("2026-06-12"),
          },
        ],
      }),
    );

    expect(result).toContain("SOVRAPPOSIZIONE_PARZIALE");
    expect(result).not.toContain("DOPPIA_ASSEGNAZIONE");
  });

  it("ignora le assegnazioni di altre squadre", () => {
    const result = codes(
      context({
        otherAssignments: [
          {
            projectId: "p-2",
            projectCode: "COM-002",
            projectCity: "Segrate",
            projectProvince: "MI",
            teamId: "team-2",
            startDate: day("2026-06-08"),
            endDate: day("2026-06-10"),
          },
        ],
      }),
    );

    expect(result).not.toContain("DOPPIA_ASSEGNAZIONE");
    expect(result).not.toContain("SOVRAPPOSIZIONE_PARZIALE");
  });

  it("rileva la squadra dichiarata non disponibile", () => {
    const result = codes(
      context({
        availabilities: [
          {
            startDate: day("2026-06-08"),
            endDate: day("2026-06-14"),
            status: "NON_DISPONIBILE",
            technicians: 0,
            reason: "Corso sicurezza",
          },
        ],
      }),
    );

    expect(result).toContain("SQUADRA_NON_DISPONIBILE");
  });

  it("segnala la disponibilita' parziale come rischio", () => {
    const checks = runPlanningChecks(
      context({
        candidate: {
          teamId: "team-1",
          startDate: day("2026-06-08"),
          endDate: day("2026-06-10"),
          technicians: 2,
          durationDays: 3,
        },
        availabilities: [
          {
            startDate: day("2026-06-08"),
            endDate: day("2026-06-14"),
            status: "PARZIALE",
            technicians: 2,
          },
        ],
      }),
    );

    const parziale = checks.find((c) => c.code === "SQUADRA_PARZIALMENTE_DISPONIBILE");
    expect(parziale?.severity).toBe("RISCHIO");
  });

  it("rileva i tecnici insufficienti", () => {
    const result = codes(
      context({
        candidate: {
          teamId: "team-1",
          startDate: day("2026-06-08"),
          endDate: day("2026-06-10"),
          technicians: 4,
          durationDays: 3,
        },
      }),
    );

    expect(result).toContain("TECNICI_INSUFFICIENTI");
  });

  it("avvisa (non blocca) la data anteriore alla prima data utile se non c'è vincolo contrattuale", () => {
    const prima = runPlanningChecks(
      context({
        candidate: {
          teamId: "team-1",
          startDate: day("2026-05-20"),
          endDate: day("2026-05-22"),
          technicians: 2,
          durationDays: 3,
        },
      }),
    );
    expect(prima.find((c) => c.code === "DATA_PRIMA_DI_PRIMA_DATA_UTILE")?.severity).toBe(
      "AVVISO",
    );

    const dopo = codes(
      context({
        candidate: {
          teamId: "team-1",
          startDate: day("2026-06-29"),
          endDate: day("2026-07-02"),
          technicians: 2,
          durationDays: 3,
        },
      }),
    );
    expect(dopo).toContain("DATA_OLTRE_ULTIMA_DATA");
  });

  it("blocca la prima data utile solo con vincolo contrattuale", () => {
    const checks = runPlanningChecks(
      context({
        project: { ...context().project, hasContractConstraint: true },
        candidate: {
          teamId: "team-1",
          startDate: day("2026-05-20"),
          endDate: day("2026-05-22"),
          technicians: 2,
          durationDays: 3,
        },
      }),
    );
    expect(
      checks.find((c) => c.code === "DATA_PRIMA_DI_PRIMA_DATA_UTILE")?.severity,
    ).toBe("BLOCCO");
  });

  it("blocca senza squadra e senza durata", () => {
    const result = codes(
      context({
        candidate: {
          teamId: null,
          startDate: day("2026-06-08"),
          endDate: day("2026-06-10"),
          technicians: null,
          durationDays: null,
        },
        team: null,
      }),
    );

    expect(result).toContain("SQUADRA_ASSENTE");
    expect(result).toContain("DURATA_ASSENTE");
  });

  it("blocca con squadra disattivata", () => {
    const result = codes(
      context({
        team: {
          id: "team-1",
          code: "SQ1",
          name: "Squadra Nord 1",
          defaultTechnicians: 3,
          isActive: false,
          province: "MI",
          macroArea: "NORD",
        },
      }),
    );

    expect(result).toContain("SQUADRA_DISATTIVATA");
  });

  it("avvisa (non blocca) con mezzo obbligatorio non confermato", () => {
    const checks = runPlanningChecks(
      context({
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

    expect(checks.find((c) => c.code === "MEZZO_NON_CONFERMATO")?.severity).toBe("AVVISO");
    expect(hasBlockingChecks(checks)).toBe(false);
  });

  it("non blocca la ripianificazione per cliente non contattato o readiness incompleta", () => {
    const result = runPlanningChecks(
      context({
        readiness: readiness({ CLIENTE_CONTATTATO: "GIALLO" }),
        readinessItems: readinessItems({ CLIENTE_CONTATTATO: "GIALLO" }),
      }),
    );

    expect(result.find((c) => c.code === "CLIENTE_NON_CONTATTATO")?.severity).toBe("AVVISO");
    expect(result.find((c) => c.code === "READINESS_BLOCCANTE")?.severity).toBe("AVVISO");
    expect(hasBlockingChecks(result)).toBe(false);
  });

  it("classifica materiale e opere civili in base allo stato", () => {
    const rosso = runPlanningChecks(
      context({
        readiness: readiness({ MATERIALE_DISPONIBILE: "ROSSO", OPERE_CIVILI: "ROSSO" }),
        readinessItems: readinessItems({
          MATERIALE_DISPONIBILE: "ROSSO",
          OPERE_CIVILI: "ROSSO",
        }),
      }),
    );
    expect(rosso.find((c) => c.code === "MATERIALE_NON_DISPONIBILE")?.severity).toBe("AVVISO");
    expect(rosso.find((c) => c.code === "OPERE_CIVILI_INCOMPLETE")?.severity).toBe("AVVISO");

    const giallo = runPlanningChecks(
      context({
        readiness: readiness({ MATERIALE_DISPONIBILE: "GIALLO" }),
        readinessItems: readinessItems({ MATERIALE_DISPONIBILE: "GIALLO" }),
      }),
    );
    expect(giallo.find((c) => c.code === "MATERIALE_NON_DISPONIBILE")?.severity).toBe("AVVISO");
  });

  it("avvisa (non blocca) con accesso non autorizzato", () => {
    const checks = runPlanningChecks(
      context({
        readiness: readiness({ ACCESSO_AUTORIZZATO: "ROSSO" }),
        readinessItems: readinessItems({ ACCESSO_AUTORIZZATO: "ROSSO" }),
      }),
    );

    expect(checks.find((c) => c.code === "ACCESSO_NON_AUTORIZZATO")?.severity).toBe("AVVISO");
    expect(hasBlockingChecks(checks)).toBe(false);
  });

  it("segnala la modifica di una pianificazione in Green Light", () => {
    const checks = runPlanningChecks(
      context({
        project: { ...context().project, greenLight: true },
      }),
    );

    expect(checks.find((c) => c.code === "MODIFICA_DOPO_GREEN_LIGHT")?.severity).toBe("RISCHIO");
  });

  it("segnala la commessa critica non confermata", () => {
    const result = codes(
      context({
        project: {
          ...context().project,
          priority: "CRITICA",
          planningStatus: "IN_PROPOSTA",
        },
      }),
    );

    expect(result).toContain("COMMESSA_CRITICA_NON_CONFERMATA");
  });

  it("avvisa quando il trasferimento geografico e' inefficiente", () => {
    const checks = runPlanningChecks(
      context({
        otherAssignments: [
          {
            projectId: "p-3",
            projectCode: "COM-003",
            projectCity: "Palermo",
            projectProvince: "PA",
            teamId: "team-1",
            startDate: day("2026-06-04"),
            endDate: day("2026-06-05"),
          },
        ],
      }),
    );

    expect(checks.find((c) => c.code === "TRASFERIMENTO_INEFFICIENTE")?.severity).toBe("AVVISO");
  });

  it("ordina i controlli per gravita' decrescente", () => {
    const checks = runPlanningChecks(
      context({
        readiness: readiness({ CLIENTE_CONTATTATO: "GIALLO" }),
        readinessItems: readinessItems({ CLIENTE_CONTATTATO: "GIALLO" }),
        project: { ...context().project, greenLight: true },
        otherAssignments: [
          {
            projectId: "p-2",
            projectCode: "COM-002",
            projectCity: "Milano",
            projectProvince: "MI",
            teamId: "team-1",
            startDate: day("2026-06-08"),
            endDate: day("2026-06-10"),
          },
        ],
      }),
    );

    const severities = checks.map((c) => c.severity);
    expect(severities.indexOf("BLOCCO")).toBeLessThan(severities.indexOf("RISCHIO"));
    expect(severities.indexOf("RISCHIO")).toBeLessThan(severities.indexOf("AVVISO"));

    const counts = countBySeverity(checks);
    expect(counts.BLOCCO).toBeGreaterThan(0);
    expect(counts.RISCHIO).toBeGreaterThan(0);
    expect(counts.AVVISO).toBeGreaterThan(0);
  });
});
