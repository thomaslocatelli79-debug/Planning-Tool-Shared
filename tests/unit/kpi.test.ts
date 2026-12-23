import { describe, expect, it } from "vitest";
import { computeKpi, type KpiInput, type KpiProject } from "@/lib/domain/kpi";

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function project(overrides: Partial<KpiProject> = {}): KpiProject {
  return {
    id: "p-1",
    code: "COM-001",
    status: "COMPLETATA",
    priority: "NORMALE",
    macroArea: "NORD",
    plannerId: "planner-1",
    plannerName: "Luca Bertani",
    teamId: "team-1",
    teamName: "SQ1 - Squadra Nord 1",
    plannedStart: day("2026-06-08"),
    plannedEnd: day("2026-06-10"),
    durationDays: 3,
    actualStart: day("2026-06-08"),
    actualEnd: day("2026-06-10"),
    actualDays: 3,
    finalOutcome: "COMPLETATA_REGOLARMENTE",
    greenLight: true,
    greenLightAt: day("2026-06-01"),
    firstProposalAt: day("2026-05-20"),
    confirmedAt: day("2026-05-25"),
    revisionCount: 1,
    postponementCount: 0,
    readinessPercent: 100,
    blockingCount: 0,
    blockingResponsibility: null,
    ...overrides,
  };
}

function input(overrides: Partial<KpiInput> = {}): KpiInput {
  return {
    projects: [project()],
    issues: [],
    teams: [{ teamId: "team-1", teamName: "SQ1 - Squadra Nord 1", capacityDays: 20 }],
    periodStart: day("2026-06-01"),
    periodEnd: day("2026-06-30"),
    ...overrides,
  };
}

describe("computeKpi", () => {
  it("conta commesse pianificate e completate", () => {
    const result = computeKpi(
      input({
        projects: [
          project(),
          project({ id: "p-2", code: "COM-002", status: "CONFERMATA", finalOutcome: null }),
          project({ id: "p-3", code: "COM-003", status: "BOZZA", plannedStart: null }),
        ],
      }),
    );

    expect(result.plannedCount).toBe(2);
    expect(result.completedCount).toBe(1);
  });

  it("non conta Ritorno/Snag annullati nel KPI operativo", () => {
    const result = computeKpi(
      input({
        returnVisits: [
          { id: "r1", type: "RITORNO", issueId: null, status: "ANNULLATO" },
          { id: "r2", type: "RITORNO", issueId: null, status: "PIANIFICATO" },
          { id: "s1", type: "SNAG", issueId: null, status: "ANNULLATO" },
          { id: "s2", type: "SNAG", issueId: null, status: "PIANIFICATO" },
        ],
        issues: [
          {
            id: "i1",
            category: "PROBLEMA_TECNICO" as const,
            severity: "MEDIA",
            status: "ANNULLATO",
            impactsPlanning: false,
            responsibility: "AZIENDA",
            followUpType: "SNAG",
          },
        ],
      }),
    );
    expect(result.returnsCount).toBe(1);
    expect(result.snagCount).toBe(1);
    expect(result.problemsCausingReturn).toBe(0);
  });

  it("calcola la percentuale di conferme al primo tentativo", () => {
    const result = computeKpi(
      input({
        projects: [
          project({ revisionCount: 1 }),
          project({ id: "p-2", code: "COM-002", revisionCount: 3 }),
        ],
      }),
    );

    expect(result.confirmedFirstAttemptPercent).toBe(50);
    expect(result.averageRevisions).toBe(2);
  });

  it("calcola i giorni medi tra proposta e conferma", () => {
    const result = computeKpi(
      input({
        projects: [
          project({ firstProposalAt: day("2026-05-20"), confirmedAt: day("2026-05-25") }),
          project({
            id: "p-2",
            code: "COM-002",
            firstProposalAt: day("2026-05-20"),
            confirmedAt: day("2026-05-23"),
          }),
        ],
      }),
    );

    expect(result.averageDaysProposalToConfirmation).toBe(4);
  });

  it("misura la Green Light con il preavviso configurato", () => {
    const projects = [
      project({ greenLightAt: day("2026-06-01"), plannedStart: day("2026-06-08") }),
      project({
        id: "p-2",
        code: "COM-002",
        greenLightAt: day("2026-06-07"),
        plannedStart: day("2026-06-08"),
      }),
    ];

    expect(computeKpi(input({ projects })).greenLightAtLeast3DaysPercent).toBe(50);
    expect(
      computeKpi(input({ projects, greenLightNoticeDays: 1 })).greenLightAtLeast3DaysPercent,
    ).toBe(100);
  });

  it("conta giornate perse e trasferte a vuoto", () => {
    const result = computeKpi(
      input({
        projects: [
          project({
            id: "p-2",
            code: "COM-002",
            status: "SOSPESA",
            finalOutcome: "NON_ESEGUITA",
            durationDays: 2,
            actualStart: day("2026-06-08"),
            actualEnd: null,
            actualDays: null,
          }),
          project({ durationDays: 3, actualDays: 4 }),
        ],
      }),
    );

    expect(result.emptyTrips).toBe(1);
    expect(result.lostDays).toBe(3);
  });

  it("calcola la puntualita' sulle commesse completate", () => {
    const result = computeKpi(
      input({
        projects: [
          project({ plannedStart: day("2026-06-08"), actualStart: day("2026-06-08") }),
          project({
            id: "p-2",
            code: "COM-002",
            plannedStart: day("2026-06-08"),
            actualStart: day("2026-06-11"),
          }),
        ],
      }),
    );

    expect(result.punctualityPercent).toBe(50);
  });

  it("confronta giorni pianificati ed effettivi", () => {
    const result = computeKpi(
      input({ projects: [project({ durationDays: 3, actualDays: 4.5 })] }),
    );

    expect(result.plannedDaysTotal).toBe(3);
    expect(result.actualDaysTotal).toBe(4.5);
  });

  it("calcola la saturazione delle squadre", () => {
    const result = computeKpi(
      input({
        projects: [project({ durationDays: 5 })],
        teams: [{ teamId: "team-1", teamName: "SQ1", capacityDays: 20 }],
      }),
    );

    expect(result.teamSaturation[0]?.assignedDays).toBe(5);
    expect(result.teamSaturation[0]?.percent).toBe(25);
  });

  it("raggruppa problemi per categoria e rinvii per causa", () => {
    const result = computeKpi(
      input({
        issues: [
          {
            id: "i-1",
            category: "MATERIALE_MANCANTE",
            severity: "ALTA",
            status: "APERTO",
            impactsPlanning: true,
            responsibility: "AZIENDA",
          },
          {
            id: "i-2",
            category: "MATERIALE_MANCANTE",
            severity: "MEDIA",
            status: "RISOLTO",
            impactsPlanning: false,
            responsibility: "AZIENDA",
          },
          {
            id: "i-3",
            category: "METEO",
            severity: "BASSA",
            status: "APERTO",
            impactsPlanning: true,
            responsibility: "TERZO",
          },
        ],
      }),
    );

    expect(result.issuesByCategory[0]).toEqual({
      key: "MATERIALE_MANCANTE",
      label: "MATERIALE_MANCANTE",
      value: 2,
    });
    expect(result.postponementsByCause.map((entry) => entry.key)).toEqual([
      "MATERIALE_MANCANTE",
      "METEO",
    ]);
  });

  it("raggruppa carico per macro-area, squadra e Planner", () => {
    const result = computeKpi(
      input({
        projects: [
          project(),
          project({ id: "p-2", code: "COM-002", macroArea: "SUD", teamId: "team-2", teamName: "SQ4" }),
        ],
      }),
    );

    expect(result.loadByMacroArea).toHaveLength(2);
    expect(result.activitiesByTeam).toHaveLength(2);
    expect(result.activitiesByPlanner[0]?.value).toBe(2);
  });

  it("attribuisce le attivita' bloccate alla responsabilita' prevalente", () => {
    const result = computeKpi(
      input({
        projects: [
          project({ blockingCount: 2, blockingResponsibility: "CLIENTE" }),
          project({
            id: "p-2",
            code: "COM-002",
            blockingCount: 1,
            blockingResponsibility: "CLIENTE",
          }),
          project({
            id: "p-3",
            code: "COM-003",
            blockingCount: 1,
            blockingResponsibility: "AZIENDA",
          }),
        ],
      }),
    );

    expect(result.blockedByResponsibility[0]).toEqual({
      key: "CLIENTE",
      label: "CLIENTE",
      value: 2,
    });
  });

  it("con nessuna commessa restituisce indicatori a zero", () => {
    const result = computeKpi(input({ projects: [], teams: [] }));

    expect(result.plannedCount).toBe(0);
    expect(result.confirmedFirstAttemptPercent).toBe(0);
    expect(result.averageRevisions).toBe(0);
    expect(result.punctualityPercent).toBe(0);
    expect(result.teamSaturation).toHaveLength(0);
  });
});
