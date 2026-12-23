import { describe, expect, it } from "vitest";
import { decideProjectCompletion } from "@/lib/domain/project-completion";

const delayHours = 24;

function visit(status: string, end: Date) {
  return {
    kind: "RETURN" as const,
    status,
    startDate: end,
    endDate: end,
  };
}

describe("return visit lifecycle decisions", () => {
  it("reopens a completed project when a future return visit is still open", () => {
    const now = new Date("2026-06-10T10:00:00.000Z");
    const decision = decideProjectCompletion({
      projectStatus: "COMPLETATA",
      delayHours,
      now,
      entities: [visit("PIANIFICATO", new Date("2026-06-20T00:00:00.000Z"))],
    });
    expect(decision.action).toBe("REOPEN");
  });

  it("keeps a confirmed project open while a return visit is due today", () => {
    const now = new Date("2026-06-10T10:00:00.000Z");
    const decision = decideProjectCompletion({
      projectStatus: "CONFERMATA",
      delayHours,
      now,
      entities: [visit("PIANIFICATO", new Date("2026-06-10T18:00:00.000Z"))],
    });
    expect(decision.action).toBe("NONE");
  });

  it("completes a confirmed project after the last elapsed return visit and the delay", () => {
    const now = new Date("2026-06-12T12:00:00.000Z");
    const decision = decideProjectCompletion({
      projectStatus: "CONFERMATA",
      delayHours,
      now,
      entities: [visit("PIANIFICATO", new Date("2026-06-10T00:00:00.000Z"))],
    });
    expect(decision.action).toBe("COMPLETE");
  });

  it("uses the latest end date when several return visits exist", () => {
    const now = new Date("2026-06-12T12:00:00.000Z");
    const stillWaiting = decideProjectCompletion({
      projectStatus: "CONFERMATA",
      delayHours,
      now,
      entities: [
        visit("PIANIFICATO", new Date("2026-06-08T00:00:00.000Z")),
        visit("PIANIFICATO", new Date("2026-06-20T00:00:00.000Z")),
      ],
    });
    expect(stillWaiting.action).toBe("NONE");

    const afterLast = decideProjectCompletion({
      projectStatus: "CONFERMATA",
      delayHours,
      now: new Date("2026-06-22T12:00:00.000Z"),
      entities: [
        visit("PIANIFICATO", new Date("2026-06-08T00:00:00.000Z")),
        visit("PIANIFICATO", new Date("2026-06-20T00:00:00.000Z")),
      ],
    });
    expect(afterLast.action).toBe("COMPLETE");
  });

  it("ignores a cancelled return visit", () => {
    const now = new Date("2026-06-12T12:00:00.000Z");
    const decision = decideProjectCompletion({
      projectStatus: "CONFERMATA",
      delayHours,
      now,
      entities: [visit("ANNULLATO", new Date("2026-06-20T00:00:00.000Z"))],
    });
    expect(decision.action).toBe("NONE");
  });

  it("does not complete while an unscheduled return visit has no end date", () => {
    const decision = decideProjectCompletion({
      projectStatus: "CONFERMATA",
      delayHours,
      now: new Date("2026-06-12T12:00:00.000Z"),
      entities: [
        {
          kind: "RETURN",
          status: "DA_PIANIFICARE",
          startDate: null,
          endDate: null,
        },
      ],
    });
    expect(decision.action).toBe("NONE");
  });
});
