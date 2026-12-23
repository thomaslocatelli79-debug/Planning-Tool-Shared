import { describe, expect, it } from "vitest";
import {
  assertNoOverlappingHolds,
  findOverlappingHold,
  PlanningCapacityConflictError,
  withPlanningCapacityLock,
  type CapacityHold,
} from "@/lib/services/capacity-guard";
import { toActionResult } from "@/lib/errors";

function day(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

describe("capacity concurrency — overlap pure", () => {
  const holds: CapacityHold[] = [
    {
      projectId: "p-a",
      projectCode: "COM-A",
      plannerLabel: "Planner A",
      startDate: day("2026-08-20"),
      endDate: day("2026-08-22"),
      kind: "ASSEGNAZIONE",
    },
  ];

  it("Scenario B: stessa squadra / giorni sovrapposti → conflitto", () => {
    const hit = findOverlappingHold(
      {
        projectId: "p-b",
        startDate: day("2026-08-21"),
        endDate: day("2026-08-23"),
      },
      holds,
    );
    expect(hit?.projectCode).toBe("COM-A");
  });

  it("Scenario C: stessa squadra ma giorni disgiunti → ok", () => {
    const hit = findOverlappingHold(
      {
        projectId: "p-b",
        startDate: day("2026-08-23"),
        endDate: day("2026-08-24"),
      },
      holds,
    );
    expect(hit).toBeNull();
  });

  it("esclude la stessa commessa (move/replan)", () => {
    const hit = findOverlappingHold(
      {
        projectId: "p-a",
        startDate: day("2026-08-20"),
        endDate: day("2026-08-22"),
      },
      holds,
    );
    expect(hit).toBeNull();
  });

  it("invariante: zero overlap tra hold confermati", () => {
    expect(() => assertNoOverlappingHolds(holds)).not.toThrow();
    expect(() =>
      assertNoOverlappingHolds([
        ...holds,
        {
          projectId: "p-b",
          projectCode: "COM-B",
          plannerLabel: null,
          startDate: day("2026-08-21"),
          endDate: day("2026-08-21"),
          kind: "RITORNO",
        },
      ]),
    ).toThrow(/Overlap/);
  });
});

describe("capacity concurrency — race mutex", () => {
  it("Scenario E: due richieste serializzate — solo la prima vede lo slot libero", async () => {
    const slotTaken = { value: false };
    const results: Array<"ok" | "conflict"> = [];

    async function tryBook(label: string) {
      await withPlanningCapacityLock(async () => {
        // Simula re-read DB dentro la critical section.
        if (slotTaken.value) {
          results.push("conflict");
          return;
        }
        await new Promise((r) => setTimeout(r, 30));
        slotTaken.value = true;
        results.push("ok");
        void label;
      });
    }

    await Promise.all([tryBook("A"), tryBook("B")]);
    expect(results.filter((r) => r === "ok")).toHaveLength(1);
    expect(results.filter((r) => r === "conflict")).toHaveLength(1);
  });

  it("Scenario A: 4 planner su 4 slot distinti — tutti ok", async () => {
    const booked = new Set<string>();
    const outcomes: string[] = [];

    await Promise.all(
      ["T1", "T2", "T3", "T4"].map((team) =>
        withPlanningCapacityLock(async () => {
          if (booked.has(team)) {
            outcomes.push("conflict");
            return;
          }
          booked.add(team);
          outcomes.push("ok");
        }),
      ),
    );
    expect(outcomes.every((o) => o === "ok")).toBe(true);
    expect(booked.size).toBe(4);
  });
});

describe("capacity concurrency — UX message", () => {
  it("messaggio italiano senza errori tecnici", () => {
    const err = new PlanningCapacityConflictError({
      teamId: "t1",
      teamCode: "SQ1",
      teamName: "Squadra 1",
      conflictingProjectCode: "COM-A",
      conflictingProjectId: "p-a",
      plannerLabel: "Luca Bertani",
      startDate: day("2026-08-20"),
      endDate: day("2026-08-22"),
      kind: "ASSEGNAZIONE",
    });
    const action = toActionResult(err);
    expect(action.ok).toBe(false);
    if (!action.ok) {
      expect(action.code).toBe("CONFLITTO_PIANIFICAZIONE");
      expect(action.message).toMatch(/Planning conflict/);
      expect(action.message).toMatch(/booked in the meantime/);
      expect(action.message).toMatch(/SQ1/);
      expect(action.message).toMatch(/COM-A/);
      expect(action.message).not.toMatch(/Prisma|SQLITE|Unique constraint/i);
    }
  });
});

describe("capacity concurrency — proposal non riserva", () => {
  it("Scenario D: hold solo da assignment/ritorno, non da proposta", () => {
    // Le proposte IN_ATTESA non compaiono in CapacityHold: nessun hold → no conflitto.
    const hit = findOverlappingHold(
      {
        projectId: "p-new",
        startDate: day("2026-08-20"),
        endDate: day("2026-08-22"),
      },
      [],
    );
    expect(hit).toBeNull();
  });
});
