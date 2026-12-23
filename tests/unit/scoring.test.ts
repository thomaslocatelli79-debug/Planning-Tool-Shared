import { describe, expect, it } from "vitest";
import {
  computeWindowEnd,
  suggestPlanning,
  type SuggestionContext,
  type SuggestionTeam,
} from "@/lib/domain/scoring";
import { computeReadiness, READINESS_TEMPLATE } from "@/lib/domain/readiness";
import type { ReadinessState } from "@/lib/domain/enums";

/** Data locale: la pianificazione ragiona per giorni, non per istanti UTC. */
function day(iso: string): Date {
  const [year, month, date] = iso.split("-").map(Number);
  return new Date(year!, month! - 1, date!);
}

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

function team(overrides: Partial<SuggestionTeam> = {}): SuggestionTeam {
  return {
    id: "team-nord",
    code: "SQ1",
    name: "Squadra Nord 1",
    isActive: true,
    defaultTechnicians: 3,
    province: "MI",
    macroArea: "NORD",
    baseCity: "Milano",
    skills: "Montaggio porte industriali|Collaudo",
    productTypes: "Porte rapide|Portoni sezionali",
    availabilities: [],
    assignments: [],
    ...overrides,
  };
}

function context(overrides: Partial<SuggestionContext> = {}): SuggestionContext {
  return {
    project: {
      id: "p-1",
      code: "COM-001",
      priority: "NORMALE",
      province: "MI",
      macroArea: "NORD",
      city: "Milano",
      latitude: 45.4642,
      longitude: 9.19,
      earliestDate: null,
      latestDate: null,
      customerTargetDate: null,
      requiredSkills: [],
      productType: "Porte rapide",
    },
    durationDays: 2,
    technicians: 2,
    readiness: readiness(),
    lifts: [],
    greenLight: true,
    teams: [team()],
    // Lunedi': evita l'effetto del salto del fine settimana nei test.
    horizonStart: day("2026-06-08"),
    ...overrides,
  };
}

describe("computeWindowEnd", () => {
  it("copre i giorni lavorativi richiesti saltando il fine settimana", () => {
    // Venerdi' 12 giugno 2026 + 3 giorni lavorativi -> martedi' 16.
    expect(computeWindowEnd(day("2026-06-12"), 3, false)).toEqual(day("2026-06-16"));
  });

  it("include il fine settimana quando ammesso", () => {
    expect(computeWindowEnd(day("2026-06-12"), 3, true)).toEqual(day("2026-06-14"));
  });

  it("una giornata sola coincide con il giorno di inizio", () => {
    expect(computeWindowEnd(day("2026-06-08"), 1, false)).toEqual(day("2026-06-08"));
  });
});

describe("suggestPlanning", () => {
  it("restituisce al massimo il numero di proposte richiesto, una per squadra", () => {
    const suggestions = suggestPlanning(
      context({
        teams: [
          team(),
          team({ id: "team-centro", code: "SQ3", name: "Squadra Centro", province: "FI" }),
          team({ id: "team-sud", code: "SQ4", name: "Squadra Sud", province: "NA" }),
          team({ id: "team-isole", code: "SQ6", name: "Squadra Isole", province: "PA" }),
        ],
      }),
      3,
    );

    expect(suggestions).toHaveLength(3);
    expect(new Set(suggestions.map((s) => s.teamId)).size).toBe(3);
  });

  it("assegna un punteggio compreso tra 0 e 100 con motivazioni", () => {
    const [best] = suggestPlanning(context());

    expect(best).toBeDefined();
    expect(best!.score).toBeGreaterThan(0);
    expect(best!.score).toBeLessThanOrEqual(100);
    expect(best!.reasons.length).toBeGreaterThan(0);
  });

  it("preferisce la squadra piu' vicina geograficamente", () => {
    const suggestions = suggestPlanning(
      context({
        teams: [
          team({ id: "team-lontana", code: "SQ9", province: "PA", baseCity: "Palermo" }),
          team({ id: "team-vicina", code: "SQ1", province: "MI", baseCity: "Milano" }),
        ],
      }),
    );

    expect(suggestions[0]?.teamId).toBe("team-vicina");
  });

  it("scarta le squadre non attive", () => {
    const suggestions = suggestPlanning(
      context({ teams: [team({ isActive: false })] }),
    );

    expect(suggestions).toHaveLength(0);
  });

  it("non propone periodi in cui la squadra e' dichiarata non disponibile", () => {
    const suggestions = suggestPlanning(
      context({
        teams: [
          team({
            availabilities: [
              {
                startDate: day("2026-06-08"),
                endDate: day("2026-06-12"),
                status: "NON_DISPONIBILE",
                technicians: 0,
              },
            ],
          }),
        ],
      }),
    );

    expect(suggestions[0]?.startDate.getTime()).toBeGreaterThan(day("2026-06-12").getTime());
  });

  it("non propone periodi sovrapposti ad assegnazioni esistenti", () => {
    const suggestions = suggestPlanning(
      context({
        teams: [
          team({
            assignments: [
              {
                projectId: "p-9",
                projectCode: "COM-009",
                projectCity: "Milano",
                projectProvince: "MI",
                startDate: day("2026-06-08"),
                endDate: day("2026-06-10"),
              },
            ],
          }),
        ],
      }),
    );

    expect(suggestions[0]?.startDate.getTime()).toBeGreaterThan(day("2026-06-10").getTime());
  });

  it("segnala come rischio la disponibilita' parziale e limita i tecnici", () => {
    const [suggestion] = suggestPlanning(
      context({
        technicians: 3,
        teams: [
          team({
            availabilities: [
              {
                startDate: day("2026-06-08"),
                endDate: day("2026-06-30"),
                status: "PARZIALE",
                technicians: 2,
              },
            ],
          }),
        ],
      }),
    );

    expect(suggestion!.risks.join(" ")).toContain("parziale");
    expect(suggestion!.technicians).toBe(2);
  });

  it("segnala le competenze mancanti", () => {
    const [suggestion] = suggestPlanning(
      context({
        project: { ...context().project, requiredSkills: ["Celle frigorifere"] },
      }),
    );

    expect(suggestion!.risks.join(" ").toLowerCase()).toContain("competenze");
  });

  it("resta selezionabile con readiness incompleta (avviso, non blocco planning)", () => {
    const [suggestion] = suggestPlanning(
      context({ readiness: readiness({ AREA_LIBERA: "ROSSO" }) }),
    );

    expect(suggestion!.selectable).toBe(true);
    expect(suggestion!.risks.join(" ")).toMatch(/Readiness/i);
  });

  it("penalizza l'assenza di Green Light", () => {
    const conGreenLight = suggestPlanning(context({ greenLight: true }))[0]!;
    const senzaGreenLight = suggestPlanning(context({ greenLight: false }))[0]!;

    expect(senzaGreenLight.score).toBeLessThan(conGreenLight.score);
  });

  it("penalizza il mezzo obbligatorio non confermato", () => {
    const senzaMezzo = suggestPlanning(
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
    )[0]!;

    expect(senzaMezzo.score).toBeLessThan(suggestPlanning(context())[0]!.score);
    expect(senzaMezzo.risks.join(" ")).toContain("Mezzo");
  });

  it("non propone date oltre l'ultima data accettabile", () => {
    const suggestions = suggestPlanning(
      context({
        project: {
          ...context().project,
          earliestDate: day("2026-06-08"),
          latestDate: day("2026-06-09"),
        },
        durationDays: 5,
      }),
    );

    expect(suggestions).toHaveLength(0);
  });

  it("rispetta la prima data utile", () => {
    const [suggestion] = suggestPlanning(
      context({
        project: { ...context().project, earliestDate: day("2026-06-22") },
      }),
    );

    expect(suggestion!.startDate.getTime()).toBeGreaterThanOrEqual(day("2026-06-22").getTime());
  });

  it("calcola i chilometri solo con coordinate di entrambe le commesse", () => {
    const [conCoordinate] = suggestPlanning(
      context({
        // Finestra stretta: costringe la proposta a seguire l'attivita' di Bologna.
        horizonDays: 3,
        teams: [
          team({
            assignments: [
              {
                projectId: "p-prec",
                projectCode: "COM-PREC",
                projectCity: "Bologna",
                projectProvince: "BO",
                latitude: 44.4949,
                longitude: 11.3426,
                startDate: day("2026-06-04"),
                endDate: day("2026-06-05"),
              },
            ],
          }),
        ],
      }),
    );
    // Bologna - Milano in linea d'aria: circa 200 km.
    expect(conCoordinate!.estimatedKm).toBeGreaterThan(150);
    expect(conCoordinate!.estimatedKm).toBeLessThan(250);

    const [senzaVicini] = suggestPlanning(context());
    expect(senzaVicini!.estimatedKm).toBeNull();
  });

  it("indica sempre macro-area di provenienza e destinazione", () => {
    const [suggestion] = suggestPlanning(context());

    expect(suggestion!.originMacroArea).toBe("North");
    expect(suggestion!.destinationMacroArea).toBe("North");
    expect(suggestion!.logistics.isEstimate).toBe(true);
  });
});
