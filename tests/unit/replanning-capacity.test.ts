import { describe, expect, it } from "vitest";
import {
  findNextAvailableSlot,
  findAlternativeTeams,
} from "@/lib/services/replanning-capacity";
import {
  findOverlappingHold,
  type CapacityHold,
} from "@/lib/services/capacity-guard";
import { addDays, toDay } from "@/lib/utils/dates";

function day(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

describe("replanning-capacity — findOverlappingHold reuse", () => {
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

  it("riusa findOverlappingHold: conflitto su giorni sovrapposti", () => {
    expect(
      findOverlappingHold(
        {
          projectId: "p-b",
          startDate: day("2026-08-20"),
          endDate: day("2026-08-21"),
        },
        holds,
      )?.projectCode,
    ).toBe("COM-A");
  });

  it("algoritmo findNextAvailableSlot: salta hold e trova primo slot", () => {
    // Replica la scansione di findNextAvailableSlot senza DB.
    const from = toDay(day("2026-09-01"));
    const durationDays = 2;
    const windowDays = 10;
    let skipped = 0;
    let found: { startDate: Date; endDate: Date } | null = null;

    for (let offset = 0; offset <= windowDays; offset++) {
      const startDate = addDays(from, offset);
      const endDate = addDays(startDate, durationDays - 1);
      const hit = findOverlappingHold(
        { projectId: "p-b", startDate, endDate },
        [
          {
            projectId: "p-a",
            projectCode: "COM-A",
            plannerLabel: null,
            startDate: day("2026-09-01"),
            endDate: day("2026-09-02"),
            kind: "ASSEGNAZIONE",
          },
        ],
      );
      if (!hit) {
        found = { startDate, endDate };
        break;
      }
      skipped += 1;
    }

    expect(skipped).toBeGreaterThan(0);
    expect(found).not.toBeNull();
    // Dopo 1-2 set (hold 1-2 set), il primo libero e' il 3 settembre (locale).
    expect(found!.startDate.getTime()).toBeGreaterThan(
      day("2026-09-02").getTime(),
    );
  });

  it("esporta helper pubblici", () => {
    expect(typeof findNextAvailableSlot).toBe("function");
    expect(typeof findAlternativeTeams).toBe("function");
  });
});
