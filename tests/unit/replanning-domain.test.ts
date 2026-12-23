import { describe, expect, it } from "vitest";
import {
  REPLANNING_CAUSES,
  canUseCambiaPlanning,
  getReplanningCause,
  isMaterialPlanningChange,
  CUSTOMER_STATUS_AFTER_REPLAN,
} from "@/lib/domain/replanning";

function day(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

describe("replanning domain", () => {
  it("espone cause catalogate con mapping problemi", () => {
    expect(REPLANNING_CAUSES.length).toBeGreaterThanOrEqual(10);
    const meteo = getReplanningCause("METEO");
    expect(meteo?.label).toBe("Weather / external event");
    expect(meteo?.issueCategory).toBe("METEO");
    const altro = getReplanningCause("ALTRO");
    expect(altro && "requiresText" in altro && altro.requiresText).toBe(true);
  });

  it("isMaterialPlanningChange: date/squadra/durata", () => {
    const base = {
      oldStart: day("2026-08-20"),
      oldEnd: day("2026-08-22"),
      oldTeamId: "t1",
      oldDuration: 3,
      newStart: day("2026-08-20"),
      newEnd: day("2026-08-22"),
      newTeamId: "t1",
      newDuration: 3,
    };
    expect(isMaterialPlanningChange(base)).toBe(false);
    expect(
      isMaterialPlanningChange({
        ...base,
        newStart: day("2026-08-25"),
        newEnd: day("2026-08-27"),
      }),
    ).toBe(true);
    expect(
      isMaterialPlanningChange({ ...base, newTeamId: "t2" }),
    ).toBe(true);
  });

  it("canUseCambiaPlanning: Admin, Operations Manager e Planner (autorità operativa)", () => {
    // Il vincolo "Planner solo se owner (plannerId === userId)" era una regressione:
    // il Planner deve poter CAMBIA PLANNING su qualsiasi commessa, senza essere
    // assegnato come plannerId. Resta bloccato solo se manca pianificazione.modifica.
    expect(
      canUseCambiaPlanning({
        role: "ADMIN",
        permissionModifica: true,
        plannerId: "p1",
        userId: "u1",
      }),
    ).toBe(true);
    expect(
      canUseCambiaPlanning({
        role: "OPERATIONS_MANAGER",
        permissionModifica: true,
        plannerId: "p1",
        userId: "u1",
      }),
    ).toBe(true);
    expect(
      canUseCambiaPlanning({
        role: "PLANNER",
        permissionModifica: true,
        plannerId: "u-planner",
        userId: "u-planner",
      }),
    ).toBe(true);
    expect(
      canUseCambiaPlanning({
        role: "PLANNER",
        permissionModifica: true,
        plannerId: "altro",
        userId: "u-planner",
      }),
    ).toBe(true);
    expect(
      canUseCambiaPlanning({
        role: "PLANNER",
        permissionModifica: false,
        plannerId: null,
        userId: "u-planner",
      }),
    ).toBe(false);
    expect(
      canUseCambiaPlanning({
        role: "INSTALLATORE",
        permissionModifica: false,
        plannerId: null,
        userId: "i1",
      }),
    ).toBe(false);
  });

  it("status cliente dopo ripianificazione", () => {
    expect(CUSTOMER_STATUS_AFTER_REPLAN).toBe("DA_RICONFERMARE");
  });
});
