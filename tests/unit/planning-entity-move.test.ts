import { describe, expect, it } from "vitest";
import {
  parseMatrixDragPayload,
  isDraggableMatrixBlock,
  serializeMatrixDragPayload,
  readMatrixDragPayload,
  writeMatrixDragPayload,
  beginMatrixDrag,
  endMatrixDrag,
  shouldIgnoreClickAfterMatrixDrag,
  planningTargetFromDrag,
} from "@/lib/domain/matrix-dnd";
import {
  buildEntityMovePatch,
  buildMatrixDragPayload,
  capacityExclusionsForTarget,
  entityMoveAuditAction,
  evaluatePlanningMoveAccess,
  holdIsSelf,
  isDraggablePlanningEntity,
  mainProjectSnapshotEqual,
  planningEntityLabel,
  planningMoveRoute,
  resolvePlanningEntityFromMatrixBlock,
  shouldMutateMainProject,
  translateInclusiveRange,
} from "@/lib/domain/planning-entity";
import { changePlanningSchema } from "@/lib/validation/schemas";
import { findOverlappingHold, type CapacityHold } from "@/lib/services/capacity-guard";
import {
  canCancelPlannedReturn,
  canRemoveCapacityBlock,
} from "@/lib/domain/manual-planning-items";

function day(iso: string): Date {
  return new Date(`${iso}T00:00:00`);
}

const mainHold: CapacityHold = {
  projectId: "proj-main",
  projectCode: "SDGFS",
  plannerLabel: null,
  startDate: day("2026-09-01"),
  endDate: day("2026-09-02"),
  kind: "ASSEGNAZIONE",
  holdId: "asg-1",
  assignmentId: "asg-1",
};

const returnHold: CapacityHold = {
  projectId: "proj-main",
  projectCode: "SDGFS (RITORNO)",
  plannerLabel: null,
  startDate: day("2026-09-03"),
  endDate: day("2026-09-04"),
  kind: "RITORNO",
  holdId: "ret-1",
};

const snagHold: CapacityHold = {
  projectId: "proj-main",
  projectCode: "SDGFS (SNAG)",
  plannerLabel: null,
  startDate: day("2026-09-10"),
  endDate: day("2026-09-10"),
  kind: "RITORNO",
  holdId: "snag-1",
};

const blockHold: CapacityHold = {
  projectId: "__avail__blk-1",
  projectCode: "FERIE",
  plannerLabel: null,
  startDate: day("2026-09-07"),
  endDate: day("2026-09-08"),
  kind: "INDISPONIBILITA",
  holdId: "blk-1",
};

const otherJob: CapacityHold = {
  projectId: "other",
  projectCode: "ALTRO",
  plannerLabel: null,
  startDate: day("2026-09-07"),
  endDate: day("2026-09-07"),
  kind: "ASSEGNAZIONE",
  holdId: "asg-other",
};

describe("planning entity MOVE — target model", () => {
  it("1. drag Ritorno risolve target RETURN e non la commessa", () => {
    const target = resolvePlanningEntityFromMatrixBlock({
      kind: "RETURN",
      id: "ret-ret-1",
      returnVisitId: "ret-1",
      returnType: "RITORNO",
    });
    expect(target).toEqual({ targetType: "RETURN", targetId: "ret-1" });
    expect(shouldMutateMainProject("RETURN")).toBe(false);
    const patch = buildEntityMovePatch({
      targetType: "RETURN",
      targetId: "ret-1",
      projectId: "proj-main",
      newTeamId: "team-b",
      newStart: day("2026-09-07"),
      newEnd: day("2026-09-08"),
      durationDays: 2,
      preserveType: "RITORNO",
    });
    expect(patch.touchMainProject).toBe(false);
    expect(patch.mainAssignmentUpdate).toBe(false);
    expect(patch.returnVisitUpdate?.id).toBe("ret-1");
    expect(patch.returnVisitUpdate?.data.type).toBe("RITORNO");
    expect(patch.returnVisitUpdate?.data.projectId).toBe("proj-main");
    expect(planningMoveRoute("RETURN")).toBe("SECONDARY");
    const payload = buildMatrixDragPayload({
      kind: "RETURN",
      id: "ret-ret-1",
      projectId: "proj-main",
      returnVisitId: "ret-1",
      returnType: "RITORNO",
      durationDays: 2,
      startDate: day("2026-09-03"),
      endDate: day("2026-09-04"),
    });
    expect(payload?.targetType).toBe("RETURN");
    expect(payload?.targetId).toBe("ret-1");
    expect(payload?.startDate).toBe("2026-09-03");
    expect(planningTargetFromDrag(payload)).toEqual({
      targetType: "RETURN",
      targetId: "ret-1",
    });
  });

  it("2. drag Snag risolve target SNAG", () => {
    const target = resolvePlanningEntityFromMatrixBlock({
      kind: "RETURN",
      id: "ret-snag-1",
      returnVisitId: "snag-1",
      returnType: "SNAG",
      category: "SNAG",
    });
    expect(target).toEqual({ targetType: "SNAG", targetId: "snag-1" });
    const patch = buildEntityMovePatch({
      targetType: "SNAG",
      targetId: "snag-1",
      projectId: "proj-main",
      newTeamId: "team-b",
      newStart: day("2026-09-12"),
      newEnd: day("2026-09-12"),
      durationDays: 1,
      preserveType: "SNAG",
    });
    expect(patch.touchMainProject).toBe(false);
    expect(patch.returnVisitUpdate?.data.type).toBe("SNAG");
  });

  it("3. main planning resta un target distinto", () => {
    const target = resolvePlanningEntityFromMatrixBlock({
      kind: "ASSIGNMENT",
      id: "asg-asg-1",
      allocationId: "asg-1",
    });
    expect(target).toEqual({ targetType: "MAIN_ASSIGNMENT", targetId: "asg-1" });
    expect(shouldMutateMainProject("MAIN_ASSIGNMENT")).toBe(true);
    expect(shouldMutateMainProject("RETURN")).toBe(false);
    expect(shouldMutateMainProject("SNAG")).toBe(false);
    expect(planningMoveRoute("MAIN_ASSIGNMENT")).toBe("MAIN");
    expect(
      mainProjectSnapshotEqual(
        {
          plannedStart: day("2026-09-01"),
          plannedEnd: day("2026-09-02"),
          assignedTeamId: "team-a",
          durationDays: 2,
        },
        {
          plannedStart: day("2026-09-01"),
          plannedEnd: day("2026-09-02"),
          assignedTeamId: "team-a",
          durationDays: 2,
        },
      ),
    ).toBe(true);
    expect(
      mainProjectSnapshotEqual(
        {
          plannedStart: day("2026-09-01"),
          plannedEnd: day("2026-09-02"),
          assignedTeamId: "team-a",
          durationDays: 2,
        },
        {
          plannedStart: day("2026-09-07"),
          plannedEnd: day("2026-09-08"),
          assignedTeamId: "team-a",
          durationDays: 2,
        },
      ),
    ).toBe(false);
  });

  it("4. drag capacity block sposta solo il blocco", () => {
    const target = resolvePlanningEntityFromMatrixBlock({
      kind: "AVAILABILITY",
      id: "avail-blk-1",
      availabilityId: "blk-1",
    });
    expect(target).toEqual({ targetType: "CAPACITY_BLOCK", targetId: "blk-1" });
    const patch = buildEntityMovePatch({
      targetType: "CAPACITY_BLOCK",
      targetId: "blk-1",
      projectId: null,
      newTeamId: "team-b",
      newStart: day("2026-09-14"),
      newEnd: day("2026-09-15"),
      durationDays: 2,
      preserveType: "FERIE",
    });
    expect(patch.touchMainProject).toBe(false);
    expect(patch.capacityBlockUpdate?.data.category).toBe("FERIE");
    expect(patch.capacityBlockUpdate?.data.status).toBe("NON_DISPONIBILE");
    expect(
      capacityExclusionsForTarget({
        targetType: "CAPACITY_BLOCK",
        targetId: "blk-1",
      }),
    ).toEqual({
      excludeAvailabilityId: "blk-1",
      collideWithSameProject: true,
    });
  });

  it("5. durata multi-day preservata nella traslazione", () => {
    const moved = translateInclusiveRange(
      day("2026-09-03"),
      day("2026-09-04"),
      day("2026-09-07"),
      2,
    );
    expect(moved.startDate).toEqual(day("2026-09-07"));
    expect(moved.endDate).toEqual(day("2026-09-08"));
    expect(Math.ceil(moved.durationDays)).toBe(2);
  });

  it("6. conflitto capacity block vs lavoro già pianificato", () => {
    const hit = findOverlappingHold(
      {
        projectId: "__avail__blk-1",
        startDate: day("2026-09-07"),
        endDate: day("2026-09-08"),
        collideWithSameProject: true,
      },
      [otherJob],
    );
    expect(hit?.projectCode).toBe("ALTRO");
  });

  it("7. conflitto Ritorno vs planning principale stessa commessa (non self)", () => {
    const holds = [mainHold, returnHold];
    const withoutSelf = holds.filter(
      (h) => !holdIsSelf(h, { kind: "RETURN", id: "ret-1" }),
    );
    expect(withoutSelf.map((h) => h.holdId)).toEqual(["asg-1"]);
    const hit = findOverlappingHold(
      {
        projectId: "proj-main",
        startDate: day("2026-09-01"),
        endDate: day("2026-09-02"),
        collideWithSameProject: true,
      },
      withoutSelf,
    );
    expect(hit?.kind).toBe("ASSEGNAZIONE");
    const selfHit = findOverlappingHold(
      {
        projectId: "proj-main",
        startDate: day("2026-09-03"),
        endDate: day("2026-09-04"),
        collideWithSameProject: true,
      },
      withoutSelf,
    );
    expect(selfHit).toBeNull();
  });

  it("8. Cambia Planning Ritorno richiede targetId", () => {
    const missing = changePlanningSchema.safeParse({
      projectId: "proj-main",
      teamId: "t1",
      startDate: "2026-09-07",
      endDate: "2026-09-08",
      reasonCode: "AFFINAMENTO_PREPLANNING",
      targetType: "RETURN",
    });
    expect(missing.success).toBe(false);
    const ok = changePlanningSchema.safeParse({
      projectId: "proj-main",
      teamId: "t1",
      startDate: "2026-09-07",
      endDate: "2026-09-08",
      reasonCode: "AFFINAMENTO_PREPLANNING",
      targetType: "RETURN",
      targetId: "ret-1",
    });
    expect(ok.success).toBe(true);
    if (!ok.success) return;
    expect(ok.data.targetType).toBe("RETURN");
    expect(ok.data.targetId).toBe("ret-1");
  });

  it("9. Cambia Planning Snag richiede targetId SNAG", () => {
    const ok = changePlanningSchema.safeParse({
      projectId: "proj-main",
      teamId: "t1",
      startDate: "2026-09-12",
      durationDays: 1,
      reasonCode: "AFFINAMENTO_PREPLANNING",
      targetType: "SNAG",
      targetId: "snag-1",
    });
    expect(ok.success).toBe(true);
    if (!ok.success) return;
    expect(ok.data.targetType).toBe("SNAG");
  });

  it("10. Cambia Planning main resta valido senza targetType (default)", () => {
    const ok = changePlanningSchema.safeParse({
      projectId: "proj-main",
      teamId: "t1",
      startDate: "2026-09-01",
      endDate: "2026-09-02",
      reasonCode: "AFFINAMENTO_PREPLANNING",
      assignmentId: "asg-1",
    });
    expect(ok.success).toBe(true);
    if (!ok.success) return;
    expect(ok.data.targetType).toBe("MAIN_ASSIGNMENT");
    const block = changePlanningSchema.safeParse({
      teamId: "t1",
      startDate: "2026-09-07",
      endDate: "2026-09-08",
      reasonCode: "AFFINAMENTO_PREPLANNING",
      targetType: "CAPACITY_BLOCK",
      targetId: "blk-1",
    });
    expect(block.success).toBe(true);
  });

  it("11. targetId errato → rifiuto", () => {
    expect(
      evaluatePlanningMoveAccess({
        entityFound: false,
        userRole: "PLANNER",
        userSupplierId: null,
        entitySupplierId: "sup-a",
      }),
    ).toEqual({ ok: false, code: "NOT_FOUND" });
  });

  it("12. target di altro supplier → rifiuto", () => {
    expect(
      evaluatePlanningMoveAccess({
        entityFound: true,
        userRole: "INSTALLATORE",
        userSupplierId: "sup-a",
        entitySupplierId: "sup-b",
      }),
    ).toEqual({ ok: false, code: "FORBIDDEN_SUPPLIER" });
    expect(
      evaluatePlanningMoveAccess({
        entityFound: true,
        userRole: "PLANNER",
        userSupplierId: null,
        entitySupplierId: "sup-b",
      }).ok,
    ).toBe(true);
  });

  it("13. audit MOVE Return", () => {
    expect(entityMoveAuditAction("RETURN")).toBe("PLANNING_RETURN_MOVED");
  });

  it("14. audit MOVE Snag", () => {
    expect(entityMoveAuditAction("SNAG")).toBe("PLANNING_SNAG_MOVED");
  });

  it("15. audit MOVE capacity block", () => {
    expect(entityMoveAuditAction("CAPACITY_BLOCK")).toBe(
      "PLANNING_CAPACITY_BLOCK_MOVED",
    );
  });

  it("16. Annulla Ritorno ancora funzionante", () => {
    expect(canCancelPlannedReturn({ status: "PIANIFICATO" }).ok).toBe(true);
    expect(canCancelPlannedReturn({ status: "ANNULLATO" }).ok).toBe(false);
  });

  it("17. Annulla Snag ancora funzionante", () => {
    expect(canCancelPlannedReturn({ status: "IN_CORSO" }).ok).toBe(true);
    expect(planningEntityLabel("SNAG")).toBe("SNAG");
  });

  it("18. Rimuovi blocco ancora funzionante", () => {
    expect(canRemoveCapacityBlock({ status: "NON_DISPONIBILE" }).ok).toBe(true);
    expect(canRemoveCapacityBlock({ status: "DISPONIBILE" }).ok).toBe(false);
  });
});

describe("matrix DnD — tutti gli occupanti", () => {
  it("RETURN, SNAG, AVAILABILITY e ASSIGNMENT sono trascinabili", () => {
    expect(isDraggableMatrixBlock({ kind: "ASSIGNMENT" })).toBe(true);
    expect(isDraggableMatrixBlock({ kind: "PREPLANNING" })).toBe(true);
    expect(isDraggableMatrixBlock({ kind: "RETURN" })).toBe(true);
    expect(isDraggableMatrixBlock({ kind: "AVAILABILITY" })).toBe(true);
    expect(isDraggablePlanningEntity({ kind: "RETURN" })).toBe(true);
  });

  it("parse accetta payload ritorno e blocco con target esplicito", () => {
    expect(
      parseMatrixDragPayload(
        JSON.stringify({
          id: "ret-1",
          kind: "RETURN",
          projectId: "p1",
          returnVisitId: "ret-1",
          targetType: "RETURN",
          targetId: "ret-1",
        }),
      )?.targetId,
    ).toBe("ret-1");
    expect(
      parseMatrixDragPayload(
        JSON.stringify({
          id: "avail-1",
          kind: "AVAILABILITY",
          availabilityId: "blk-1",
          targetType: "CAPACITY_BLOCK",
          targetId: "blk-1",
        }),
      )?.targetType,
    ).toBe("CAPACITY_BLOCK");
  });

  it("WebView2: text/plain resta sufficiente anche per RETURN", () => {
    const payload = serializeMatrixDragPayload({
      id: "ret-1",
      kind: "RETURN",
      projectId: "p1",
      returnVisitId: "ret-1",
      durationDays: 2,
    });
    const dt = {
      store: {} as Record<string, string>,
      setData(type: string, data: string) {
        this.store[type] = data;
      },
      getData(type: string) {
        return this.store[type] ?? "";
      },
      effectAllowed: "none",
    };
    writeMatrixDragPayload(dt, payload);
    dt.store["application/json"] = "";
    const parsed = readMatrixDragPayload(dt);
    expect(parsed?.kind).toBe("RETURN");
    expect(parsed?.targetType).toBe("RETURN");
    expect(parsed?.targetId).toBe("ret-1");
    const compact = JSON.parse(payload) as { targetType?: string };
    expect(compact.targetType).toBe("RETURN");
  });

  it("dopo un drag il click sul chip va ignorato (WebView2)", () => {
    beginMatrixDrag();
    expect(shouldIgnoreClickAfterMatrixDrag()).toBe(true);
    endMatrixDrag();
    expect(shouldIgnoreClickAfterMatrixDrag(Date.now())).toBe(true);
    expect(shouldIgnoreClickAfterMatrixDrag(Date.now() + 800)).toBe(false);
  });
});

describe("capacity self-exclusion", () => {
  it("snag non confligge con se stesso", () => {
    const holds = [snagHold, mainHold];
    const withoutSelf = holds.filter(
      (h) => !holdIsSelf(h, { kind: "SNAG", id: "snag-1" }),
    );
    const hit = findOverlappingHold(
      {
        projectId: "proj-main",
        startDate: day("2026-09-10"),
        endDate: day("2026-09-10"),
        collideWithSameProject: true,
      },
      withoutSelf,
    );
    expect(hit).toBeNull();
  });

  it("blocco non confligge con se stesso ma sì con altri lavori", () => {
    const withoutSelf = [blockHold, otherJob].filter(
      (h) => !holdIsSelf(h, { kind: "CAPACITY_BLOCK", id: "blk-1" }),
    );
    expect(
      findOverlappingHold(
        {
          projectId: "__avail__blk-1",
          startDate: day("2026-09-07"),
          endDate: day("2026-09-08"),
          collideWithSameProject: true,
        },
        withoutSelf,
      )?.holdId,
    ).toBe("asg-other");
  });
});
