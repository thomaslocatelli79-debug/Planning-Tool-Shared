/**
 * Target esplicito di uno spostamento in matrice / CAMBIA PLANNING.
 * Non si inferisce il pezzo da spostare dal solo projectId.
 */
import { addDays, inclusiveDays, toDay, weekKey } from "@/lib/utils/dates";
import { canSeeProject, canSeeTeam } from "@/lib/domain/permissions";
import type { Role } from "@/lib/domain/enums";

export const PLANNING_ENTITY_TYPES = [
  "MAIN_ASSIGNMENT",
  "RETURN",
  "SNAG",
  "CAPACITY_BLOCK",
] as const;

export type PlanningEntityType = (typeof PLANNING_ENTITY_TYPES)[number];

export const MATRIX_DRAG_KINDS = [
  "ASSIGNMENT",
  "PREPLANNING",
  "RETURN",
  "AVAILABILITY",
] as const;

export type MatrixOccupantKind = (typeof MATRIX_DRAG_KINDS)[number];

export type PlanningMoveTarget = {
  targetType: PlanningEntityType;
  targetId: string;
};

/** Payload compatto per HTML5 DnD (WebView2: niente oggetti Date / payload enorme). */
export type MatrixDragEntityPayload = PlanningMoveTarget & {
  id: string;
  kind: MatrixOccupantKind;
  projectId?: string;
  allocationId?: string | null;
  returnVisitId?: string | null;
  availabilityId?: string | null;
  returnType?: string | null;
  durationDays?: number;
  startDate?: string;
  endDate?: string;
  teamId?: string | null;
};

export type MainProjectSnapshot = {
  plannedStart: Date | string | null | undefined;
  plannedEnd: Date | string | null | undefined;
  assignedTeamId: string | null | undefined;
  durationDays: number | null | undefined;
};

function isoDay(value: Date | string | null | undefined): string | undefined {
  if (!value) return undefined;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return undefined;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function isPlanningEntityType(
  value: string | null | undefined,
): value is PlanningEntityType {
  return (
    value === "MAIN_ASSIGNMENT" ||
    value === "RETURN" ||
    value === "SNAG" ||
    value === "CAPACITY_BLOCK"
  );
}

export function isDraggableMatrixKind(kind: string): boolean {
  return (MATRIX_DRAG_KINDS as readonly string[]).includes(kind);
}

/** Qualsiasi occupante di cella (commessa, ritorno, snag, blocco) è trascinabile. */
export function isDraggablePlanningEntity(block: { kind: string }): boolean {
  return isDraggableMatrixKind(block.kind);
}

export function planningEntityLabel(type: PlanningEntityType): string {
  switch (type) {
    case "RETURN":
      return "RITORNO";
    case "SNAG":
      return "SNAG";
    case "CAPACITY_BLOCK":
      return "Blocco capacità";
    default:
      return "Pianificazione principale";
  }
}

/** User-facing name. Audit and notification text keep planningEntityLabel. */
export function planningEntityUserLabel(type: PlanningEntityType): string {
  switch (type) {
    case "RETURN":
      return "Return Visit";
    case "SNAG":
      return "SNAG";
    case "CAPACITY_BLOCK":
      return "Capacity block";
    default:
      return "Main planning";
  }
}

export function entityMoveAuditAction(type: PlanningEntityType): string {
  switch (type) {
    case "RETURN":
      return "PLANNING_RETURN_MOVED";
    case "SNAG":
      return "PLANNING_SNAG_MOVED";
    case "CAPACITY_BLOCK":
      return "PLANNING_CAPACITY_BLOCK_MOVED";
    default:
      return "PLANNING_CHANGED";
  }
}

export function shouldMutateMainProject(type: PlanningEntityType): boolean {
  return type === "MAIN_ASSIGNMENT";
}

export function isSecondaryPlanningEntity(type: PlanningEntityType): boolean {
  return type !== "MAIN_ASSIGNMENT";
}

/**
 * Trasla un intervallo inclusivo conservando la durata (anche frazionaria in giorni interi di calendario).
 * Esempio: 3–4 settembre trascinato sul 7 → 7–8 settembre.
 */
export function translateInclusiveRange(
  originalStart: Date | string,
  originalEnd: Date | string,
  newStart: Date | string,
  durationDays?: number,
): { startDate: Date; endDate: Date; durationDays: number } {
  const start = toDay(newStart);
  const duration = Math.max(
    1,
    durationDays != null
      ? Math.ceil(durationDays)
      : inclusiveDays(originalStart, originalEnd),
  );
  return {
    startDate: start,
    endDate: addDays(start, duration - 1),
    durationDays: durationDays ?? duration,
  };
}

export function resolvePlanningEntityFromMatrixBlock(block: {
  kind: string;
  id: string;
  allocationId?: string | null;
  returnVisitId?: string | null;
  availabilityId?: string | null;
  returnType?: string | null;
  category?: string | null;
  targetType?: string | null;
  targetId?: string | null;
}): PlanningMoveTarget | null {
  const explicitType = block.targetType?.trim();
  const explicitId = block.targetId?.trim();
  if (isPlanningEntityType(explicitType) && explicitId) {
    return { targetType: explicitType, targetId: explicitId };
  }
  if (block.kind === "ASSIGNMENT" || block.kind === "PREPLANNING") {
    const fromAlloc = block.allocationId?.trim() || "";
    const fromId = block.id.startsWith("asg-") ? block.id.slice(4) : "";
    const targetId = fromAlloc || fromId;
    if (!targetId) return null;
    return { targetType: "MAIN_ASSIGNMENT", targetId };
  }
  if (block.kind === "RETURN") {
    const targetId =
      block.returnVisitId?.trim() ||
      (block.id.startsWith("ret-") ? block.id.slice(4) : "");
    if (!targetId) return null;
    const isSnag = block.returnType === "SNAG" || block.category === "SNAG";
    return { targetType: isSnag ? "SNAG" : "RETURN", targetId };
  }
  if (block.kind === "AVAILABILITY") {
    const targetId =
      block.availabilityId?.trim() ||
      (block.id.startsWith("avail-") ? block.id.slice(6) : "");
    if (!targetId) return null;
    return { targetType: "CAPACITY_BLOCK", targetId };
  }
  return null;
}

/** Payload DnD: il server riceve targetType+targetId, mai solo projectId. */
export function buildMatrixDragPayload(block: {
  id: string;
  kind: string;
  projectId?: string | null;
  allocationId?: string | null;
  returnVisitId?: string | null;
  availabilityId?: string | null;
  returnType?: string | null;
  category?: string | null;
  durationDays?: number;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
  teamId?: string | null;
}): MatrixDragEntityPayload | null {
  const resolved = resolvePlanningEntityFromMatrixBlock(block);
  if (!resolved || !isDraggableMatrixKind(block.kind)) return null;
  return {
    id: block.id,
    kind: block.kind as MatrixOccupantKind,
    projectId: block.projectId ?? undefined,
    allocationId: block.allocationId ?? null,
    returnVisitId: block.returnVisitId ?? null,
    availabilityId: block.availabilityId ?? null,
    returnType: block.returnType ?? null,
    durationDays: block.durationDays,
    startDate: isoDay(block.startDate),
    endDate: isoDay(block.endDate),
    teamId: block.teamId ?? null,
    targetType: resolved.targetType,
    targetId: resolved.targetId,
  };
}

export function planningMoveRoute(
  targetType: PlanningEntityType,
): "MAIN" | "SECONDARY" {
  return isSecondaryPlanningEntity(targetType) ? "SECONDARY" : "MAIN";
}

export function mainProjectSnapshotEqual(
  before: MainProjectSnapshot,
  after: MainProjectSnapshot,
): boolean {
  const t = (value: Date | string | null | undefined) => {
    if (!value) return null;
    const d = value instanceof Date ? value : new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.getTime();
  };
  return (
    t(before.plannedStart) === t(after.plannedStart) &&
    t(before.plannedEnd) === t(after.plannedEnd) &&
    (before.assignedTeamId ?? null) === (after.assignedTeamId ?? null) &&
    (before.durationDays ?? null) === (after.durationDays ?? null)
  );
}

export function capacityExclusionsForTarget(target: PlanningMoveTarget): {
  excludeReturnVisitId?: string;
  excludeAvailabilityId?: string;
  excludeAssignmentId?: string;
  collideWithSameProject: boolean;
} {
  if (target.targetType === "RETURN" || target.targetType === "SNAG") {
    return {
      excludeReturnVisitId: target.targetId,
      collideWithSameProject: true,
    };
  }
  if (target.targetType === "CAPACITY_BLOCK") {
    return {
      excludeAvailabilityId: target.targetId,
      collideWithSameProject: true,
    };
  }
  return {
    excludeAssignmentId: target.targetId || undefined,
    collideWithSameProject: false,
  };
}

export function evaluatePlanningMoveAccess(input: {
  entityFound: boolean;
  userRole: string;
  userSupplierId: string | null;
  entitySupplierId: string | null;
  destinationTeamSupplierId?: string | null;
}):
  | { ok: true }
  | { ok: false; code: "NOT_FOUND" | "FORBIDDEN_SUPPLIER" } {
  if (!input.entityFound) {
    return { ok: false, code: "NOT_FOUND" };
  }
  const user = {
    id: "access-check",
    role: input.userRole as Role,
    supplierId: input.userSupplierId,
  };
  if (!canSeeProject(user, { supplierId: input.entitySupplierId })) {
    return { ok: false, code: "FORBIDDEN_SUPPLIER" };
  }
  if (
    input.destinationTeamSupplierId &&
    !canSeeTeam(user, { supplierId: input.destinationTeamSupplierId })
  ) {
    return { ok: false, code: "FORBIDDEN_SUPPLIER" };
  }
  return { ok: true };
}

export type EntityMovePatch = {
  touchMainProject: boolean;
  mainAssignmentUpdate: boolean;
  returnVisitUpdate: {
    id: string;
    data: {
      teamId: string;
      supplierId?: string | null;
      plannedStart: Date;
      plannedEnd: Date;
      durationDays: number;
      technicians?: number;
      type: string;
      projectId: string;
    };
  } | null;
  capacityBlockUpdate: {
    id: string;
    data: {
      teamId: string;
      startDate: Date;
      endDate: Date;
      weekKey: string;
      status: "NON_DISPONIBILE";
      category: string | null;
    };
  } | null;
};

/** Piano di scrittura puro: Return/Snag/Block non toccano la commessa madre. */
export function buildEntityMovePatch(input: {
  targetType: PlanningEntityType;
  targetId: string;
  projectId: string | null;
  newTeamId: string;
  newSupplierId?: string | null;
  newStart: Date;
  newEnd: Date;
  durationDays: number;
  technicians?: number;
  preserveType: string;
}): EntityMovePatch {
  if (input.targetType === "MAIN_ASSIGNMENT") {
    return {
      touchMainProject: true,
      mainAssignmentUpdate: true,
      returnVisitUpdate: null,
      capacityBlockUpdate: null,
    };
  }
  if (input.targetType === "RETURN" || input.targetType === "SNAG") {
    return {
      touchMainProject: false,
      mainAssignmentUpdate: false,
      returnVisitUpdate: {
        id: input.targetId,
        data: {
          teamId: input.newTeamId,
          supplierId: input.newSupplierId ?? null,
          plannedStart: input.newStart,
          plannedEnd: input.newEnd,
          durationDays: input.durationDays,
          technicians: input.technicians,
          type: input.preserveType,
          projectId: input.projectId ?? "",
        },
      },
      capacityBlockUpdate: null,
    };
  }
  return {
    touchMainProject: false,
    mainAssignmentUpdate: false,
    returnVisitUpdate: null,
    capacityBlockUpdate: {
      id: input.targetId,
      data: {
        teamId: input.newTeamId,
        startDate: input.newStart,
        endDate: input.newEnd,
        weekKey: weekKey(input.newStart),
        status: "NON_DISPONIBILE",
        category: input.preserveType || null,
      },
    },
  };
}

export function holdIsSelf(
  hold: { kind: string; holdId?: string | null },
  exclude: { kind: string; id: string },
): boolean {
  if (!hold.holdId) return false;
  if (hold.holdId !== exclude.id) return false;
  if (exclude.kind === "RETURN" || exclude.kind === "SNAG") {
    return hold.kind === "RITORNO";
  }
  if (exclude.kind === "CAPACITY_BLOCK") {
    return hold.kind === "INDISPONIBILITA";
  }
  if (exclude.kind === "MAIN_ASSIGNMENT") {
    return hold.kind === "ASSEGNAZIONE" || hold.kind === "PREPLANNING";
  }
  return hold.kind === exclude.kind;
}
