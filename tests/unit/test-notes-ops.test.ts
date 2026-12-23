import { describe, expect, it } from "vitest";
import { DEFAULT_PLANNING_WEEKS } from "@/lib/constants";
import {
  isDeliveryComplete,
  isLogisticsOk,
  isUnloadingComplete,
  listSchedaOperativaGaps,
} from "@/lib/domain/scheda-operativa";
import { listGreenLightGaps } from "@/lib/domain/greenlight-checklist";
import { changePlanningSchema } from "@/lib/validation/schemas";
import {
  CAPACITY_BLOCK_CATEGORIES,
  capacityBlockRequiresText,
} from "@/lib/domain/capacity-blocks";
import { DEFAULT_PROBLEM_RESOLUTIONS } from "@/lib/domain/problem-resolution";
import { hasBlockingChecks, runPlanningChecks } from "@/lib/domain/conflicts";
import { computeReadiness, READINESS_TEMPLATE } from "@/lib/domain/readiness";
import type { CheckContext } from "@/lib/domain/conflicts";

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe("Note #001–#011 domain", () => {
  it("#001 logistica OK solo con consegna definita + scarico", () => {
    expect(isDeliveryComplete("DA_CONSEGNARE")).toBe(false);
    expect(isUnloadingComplete("CLIENTE")).toBe(true);
    expect(isLogisticsOk("", "CLIENTE")).toBe(false);
    expect(isLogisticsOk("DA_CONSEGNARE", "AZIENDA")).toBe(false);
    expect(isLogisticsOk("GIA_CONSEGNATO", "INSTALLATORE")).toBe(true);

    const gaps = listSchedaOperativaGaps({
      siteAccess: "N_A",
      hsDocs: "N_A",
      electrical: ["NESSUNA"],
      civil: ["NESSUNA"],
      otherWorks: "Nessuna",
      otherWorksNa: true,
      delivery: "DA_CONSEGNARE",
      unloading: "CLIENTE",
      liftResponsibility: "NON_RICHIESTO",
      liftTypes: [],
    });
    expect(gaps.map((g) => g.code)).toContain("DELIVERY_PENDING");

    const gl = listGreenLightGaps({
      hasOfficialDates: true,
      hasSupplier: true,
      hasTeam: true,
      installerAccepted: true,
      customerAccepted: true,
      hsSiteAccessStatus: "N_A",
      hsDocsStatus: "N_A",
      accessApproved: true,
      readinessBlocked: false,
      liftingResponsibility: "NON_RICHIESTO",
      deliveryStatus: "DA_CONSEGNARE",
      unloadingStatus: "CLIENTE",
      openBlockingIssues: 0,
    });
    expect(gl.map((g) => g.code)).toContain("LOGISTICS");
  });

  it("#002 default planning 4 settimane", () => {
    expect(DEFAULT_PLANNING_WEEKS).toBe(4);
  });

  it("#004 CAMBIA PLANNING non richiede digitazione CAMBIA", () => {
    const parsed = changePlanningSchema.safeParse({
      projectId: "p1",
      teamId: "t1",
      startDate: "2026-09-01",
      endDate: "2026-09-03",
      reasonCode: "METEO",
    });
    expect(parsed.success).toBe(true);
  });

  it("#005 estensione 1→3 giorni su capacità libera non è bloccata da readiness", () => {
    const readiness = computeReadiness(
      READINESS_TEMPLATE.map((template) => ({
        code: template.code,
        label: template.label,
        state: "ROSSO" as const,
        isBlocking: template.isBlocking,
        responsibility: template.defaultResponsibility,
      })),
    );
    const ctx: CheckContext = {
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
      readiness,
      readinessItems: READINESS_TEMPLATE.map((t) => ({
        code: t.code,
        label: t.label,
        state: "ROSSO",
        isBlocking: t.isBlocking,
      })),
      lifts: [],
      availabilities: [],
      otherAssignments: [],
    };
    const checks = runPlanningChecks(ctx);
    expect(hasBlockingChecks(checks)).toBe(false);
  });

  it("#006 catalogo risoluzione senza testo obbligatorio", () => {
    expect(DEFAULT_PROBLEM_RESOLUTIONS.some((r) => r.code === "RIPIANIFICATO")).toBe(
      true,
    );
    expect(
      DEFAULT_PROBLEM_RESOLUTIONS.every((r) => !("requiresText" in r && r.requiresText)),
    ).toBe(true);
  });

  it("#010 categorie blocco capacità", () => {
    const codes = CAPACITY_BLOCK_CATEGORIES.map((c) => c.code);
    expect(codes).toEqual(
      expect.arrayContaining(["SERVICE", "MALATTIA", "FORMAZIONE", "FERIE", "ALTRO"]),
    );
    expect(capacityBlockRequiresText("ALTRO")).toBe(true);
    expect(capacityBlockRequiresText("FERIE")).toBe(false);
  });
});
