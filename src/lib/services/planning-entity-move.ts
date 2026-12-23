/**
 * Motore unico di MOVE per elementi secondari della matrice:
 * Ritorno, Snag, blocco capacità (Ferie/Indisponibile/Formazione/Service/Altro).
 * La commessa principale NON viene modificata.
 */
import { prisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/guard";
import { AppError, NotFoundError, PermissionError } from "@/lib/errors";
import { formatRange, toDay, weekKey } from "@/lib/utils/dates";
import { getRequestIp } from "@/lib/request";
import {
  assertProjectVisibleToUser,
  assertTeamVisibleToUser,
} from "@/lib/security/scope";
import { recordAudit } from "@/lib/services/audit";
import {
  assertTeamCapacityFree,
  PlanningCapacityConflictError,
  withPlanningCapacityLock,
} from "@/lib/services/capacity-guard";
import { notifyCompanySide, notifyRoles } from "@/lib/services/notifications";
import { refreshProjectPages } from "@/lib/services/project-access";
import { revalidatePath } from "next/cache";
import { syncProjectCompletion } from "@/lib/services/project-completion";
import {
  buildEntityMovePatch,
  capacityExclusionsForTarget,
  entityMoveAuditAction,
  evaluatePlanningMoveAccess,
  isSecondaryPlanningEntity,
  mainProjectSnapshotEqual,
  planningEntityLabel,
  planningEntityUserLabel,
  planningMoveRoute,
  shouldMutateMainProject,
  type PlanningEntityType,
} from "@/lib/domain/planning-entity";
import { canCancelPlannedReturn, canRemoveCapacityBlock } from "@/lib/domain/manual-planning-items";
import { capacityBlockLabel } from "@/lib/domain/capacity-blocks";

export type SecondaryMoveInput = {
  user: CurrentUser;
  targetType: PlanningEntityType;
  targetId: string;
  teamId: string;
  startDate: Date;
  endDate: Date;
  durationDays: number;
  technicians?: number;
  motivation: string;
  allocationMode?: string;
};

export type SecondaryMoveResult = {
  parentProjectId: string | null;
  label: string;
  auditAction: string;
};

function revalidateCapacitySurfaces(projectId?: string | null) {
  revalidatePath("/planning");
  revalidatePath("/disponibilita");
  revalidatePath("/calendario");
  revalidatePath("/dashboard");
  if (projectId) refreshProjectPages(projectId);
}

/**
 * Dispatcher unico: Drag&Drop e CAMBIA PLANNING passano da qui.
 * MAIN torna al chiamante (applyPlan); Return/Snag/Block si spostano qui.
 */
export async function dispatchPlanningMove(
  input: SecondaryMoveInput,
): Promise<
  | { route: "MAIN" }
  | { route: "SECONDARY"; result: SecondaryMoveResult }
> {
  if (planningMoveRoute(input.targetType) === "MAIN") {
    return { route: "MAIN" };
  }
  return {
    route: "SECONDARY",
    result: await moveSecondaryPlanningEntity(input),
  };
}

export async function moveSecondaryPlanningEntity(
  input: SecondaryMoveInput,
): Promise<SecondaryMoveResult> {
  if (!isSecondaryPlanningEntity(input.targetType)) {
    throw new AppError("Use the main planning flow.");
  }
  if (input.allocationMode && input.allocationMode !== "MOVE") {
    throw new AppError(
      "ADD RESOURCE and MERGE apply only to the main project.",
    );
  }
  if (!input.targetId?.trim()) {
    throw new AppError("Specify the planning item to move.", {
      code: "TARGET_MANCANTE",
    });
  }

  const startDate = toDay(input.startDate);
  const endDate = toDay(input.endDate);
  if (endDate < startDate) {
    throw new AppError("The period is not valid.");
  }

  if (input.targetType === "CAPACITY_BLOCK") {
    return moveCapacityBlock(input, startDate, endDate);
  }
  return moveReturnOrSnag(input, startDate, endDate);
}

async function moveReturnOrSnag(
  input: SecondaryMoveInput,
  startDate: Date,
  endDate: Date,
): Promise<SecondaryMoveResult> {
  const row = await prisma.returnVisit.findFirst({
    where: { id: input.targetId, deletedAt: null },
    include: {
      project: {
        select: {
          id: true,
          code: true,
          supplierId: true,
          plannerId: true,
          plannedStart: true,
          plannedEnd: true,
          assignedTeamId: true,
          durationDays: true,
        },
      },
      team: { select: { id: true, code: true, supplierId: true } },
    },
  });

  const access = evaluatePlanningMoveAccess({
    entityFound: Boolean(row),
    userRole: input.user.role,
    userSupplierId: input.user.supplierId,
    entitySupplierId: row?.project.supplierId ?? row?.supplierId ?? null,
  });
  if (!row || access.ok === false && access.code === "NOT_FOUND") {
    throw new NotFoundError("Planning item not found.");
  }
  if (access.ok === false && access.code === "FORBIDDEN_SUPPLIER") {
    throw new PermissionError(
      "This intervention belongs to another supplier.",
    );
  }
  if (!row) throw new NotFoundError("Planning item not found.");

  await assertProjectVisibleToUser(input.user, row.project);
  if (row.team) await assertTeamVisibleToUser(input.user, row.team);

  const expectedType = input.targetType === "SNAG" ? "SNAG" : "RITORNO";
  if (row.type !== expectedType) {
    throw new AppError(
      `This item is not a ${planningEntityUserLabel(input.targetType)}.`,
      { code: "TARGET_TIPO_ERRATO" },
    );
  }

  const movable = canCancelPlannedReturn({
    status: row.status,
    deletedAt: row.deletedAt,
  });
  if (!movable.ok) {
    throw new AppError(
      row.status === "COMPLETATO"
        ? "A completed intervention cannot be moved from here."
        : movable.reason,
    );
  }

  const team = await prisma.team.findFirst({
    where: { id: input.teamId, deletedAt: null },
    select: { id: true, code: true, name: true, supplierId: true, isActive: true },
  });
  if (!team) throw new AppError("Crew not found.");
  await assertTeamVisibleToUser(input.user, team);

  const destAccess = evaluatePlanningMoveAccess({
    entityFound: true,
    userRole: input.user.role,
    userSupplierId: input.user.supplierId,
    entitySupplierId: row.project.supplierId,
    destinationTeamSupplierId: team.supplierId,
  });
  if (destAccess.ok === false) {
    throw new PermissionError(
      "The destination crew belongs to another supplier.",
    );
  }

  const patch = buildEntityMovePatch({
    targetType: input.targetType,
    targetId: row.id,
    projectId: row.projectId,
    newTeamId: team.id,
    newSupplierId: team.supplierId,
    newStart: startDate,
    newEnd: endDate,
    durationDays: input.durationDays,
    technicians: input.technicians ?? row.technicians,
    preserveType: row.type,
  });
  if (shouldMutateMainProject(input.targetType) || patch.touchMainProject) {
    throw new AppError("Invariant violated: the move must not change the project.");
  }

  const ip = await getRequestIp();
  const mainSnapshot = {
    plannedStart: row.project.plannedStart,
    plannedEnd: row.project.plannedEnd,
    assignedTeamId: row.project.assignedTeamId,
    durationDays: row.project.durationDays,
  };

  await withPlanningCapacityLock(async () => {
    await prisma.$transaction(async (tx) => {
      await assertTeamCapacityFree(tx, {
        teamId: team.id,
        projectId: row.projectId,
        projectCode: `${row.project.code} (${row.type})`,
        startDate,
        endDate,
        userId: input.user.id,
        userLabel: input.user.fullName,
        ...capacityExclusionsForTarget({
          targetType: input.targetType,
          targetId: row.id,
        }),
      });

      const data = patch.returnVisitUpdate?.data;
      if (!data) {
        throw new AppError("Intervention patch is missing.");
      }
      await tx.returnVisit.update({
        where: { id: row.id },
        data: {
          teamId: data.teamId,
          supplierId: data.supplierId ?? team.supplierId,
          plannedStart: data.plannedStart,
          plannedEnd: data.plannedEnd,
          durationDays: data.durationDays,
          technicians: data.technicians ?? row.technicians,
          type: data.type,
          status: row.status === "DA_PIANIFICARE" ? "PIANIFICATO" : row.status,
        },
      });

      const projectAfter = await tx.project.findFirst({
        where: { id: row.projectId },
        select: {
          plannedStart: true,
          plannedEnd: true,
          assignedTeamId: true,
          durationDays: true,
        },
      });
      if (
        projectAfter &&
        !mainProjectSnapshotEqual(mainSnapshot, projectAfter)
      ) {
        throw new AppError(
          "Invariant: the main project must not change when a Return Visit or Snag is moved.",
        );
      }

      await recordAudit(tx, {
        userId: input.user.id,
        userLabel: input.user.fullName,
        action: entityMoveAuditAction(input.targetType),
        entity: "ReturnVisit",
        entityId: row.id,
        entityLabel: row.project.code,
        summary: `MOVE ${planningEntityLabel(input.targetType)} ${row.project.code}: ${formatRange(startDate, endDate)} · ${team.code}`,
        details: {
          targetType: input.targetType,
          targetId: row.id,
          projectId: row.projectId,
          previous: {
            teamId: row.teamId,
            plannedStart: row.plannedStart?.toISOString() ?? null,
            plannedEnd: row.plannedEnd?.toISOString() ?? null,
            durationDays: row.durationDays,
          },
          nuovo: {
            teamId: team.id,
            plannedStart: startDate.toISOString(),
            plannedEnd: endDate.toISOString(),
            durationDays: input.durationDays,
          },
          mainProjectUnchanged: mainSnapshot,
          motivation: input.motivation,
        },
        ip,
      });
    });
  });

  await notifyCompanySide(prisma, {
    excludeUserId: input.user.id,
    plannerId: row.project.plannerId,
    payload: {
      type: "DATA_CAMBIATA",
      title: `${planningEntityLabel(input.targetType)} spostato — ${row.project.code}`,
      body: `Nuovo periodo: ${formatRange(startDate, endDate)} (${team.code}). La commessa principale non è stata modificata.`,
      severity: "AVVISO",
      projectId: row.projectId,
      link: `/planning?progetto=${row.projectId}`,
    },
  });

  const previousSupplierId = row.supplierId ?? row.team?.supplierId ?? row.project.supplierId;
  if (team.supplierId && team.supplierId !== previousSupplierId) {
    await notifyRoles(prisma, {
      roles: ["INSTALLATORE"],
      supplierId: team.supplierId,
      excludeUserId: input.user.id,
      payload: {
        type: "DATA_CAMBIATA",
        title: `${planningEntityLabel(input.targetType)} spostato — ${row.project.code}`,
        body: `Nuovo periodo: ${formatRange(startDate, endDate)} (${team.code}).`,
        severity: "AVVISO",
        projectId: row.projectId,
        link: `/planning?progetto=${row.projectId}`,
      },
    });
  }

  await syncProjectCompletion(row.projectId, prisma, {
    userId: input.user.id,
    userLabel: input.user.fullName,
  });
  revalidateCapacitySurfaces(row.projectId);
  return {
    parentProjectId: row.projectId,
    label: planningEntityUserLabel(input.targetType),
    auditAction: entityMoveAuditAction(input.targetType),
  };
}

async function moveCapacityBlock(
  input: SecondaryMoveInput,
  startDate: Date,
  endDate: Date,
): Promise<SecondaryMoveResult> {
  const row = await prisma.teamAvailability.findFirst({
    where: { id: input.targetId, deletedAt: null },
    include: {
      team: { select: { id: true, code: true, name: true, supplierId: true } },
    },
  });

  const access = evaluatePlanningMoveAccess({
    entityFound: Boolean(row),
    userRole: input.user.role,
    userSupplierId: input.user.supplierId,
    entitySupplierId: row?.team.supplierId ?? null,
  });
  if (!row || (access.ok === false && access.code === "NOT_FOUND")) {
    throw new NotFoundError("Planning item not found.");
  }
  if (access.ok === false && access.code === "FORBIDDEN_SUPPLIER") {
    throw new PermissionError(
      "This block belongs to another supplier.",
    );
  }
  if (!row) throw new NotFoundError("Planning item not found.");

  await assertTeamVisibleToUser(input.user, row.team);

  const removable = canRemoveCapacityBlock({
    status: row.status,
    deletedAt: row.deletedAt,
  });
  if (!removable.ok) {
    throw new AppError(removable.reason);
  }

  const team = await prisma.team.findFirst({
    where: { id: input.teamId, deletedAt: null },
    select: { id: true, code: true, name: true, supplierId: true },
  });
  if (!team) throw new AppError("Crew not found.");
  await assertTeamVisibleToUser(input.user, team);

  const destAccess = evaluatePlanningMoveAccess({
    entityFound: true,
    userRole: input.user.role,
    userSupplierId: input.user.supplierId,
    entitySupplierId: row.team.supplierId,
    destinationTeamSupplierId: team.supplierId,
  });
  if (destAccess.ok === false) {
    throw new PermissionError(
      "The destination crew belongs to another supplier.",
    );
  }

  const patch = buildEntityMovePatch({
    targetType: "CAPACITY_BLOCK",
    targetId: row.id,
    projectId: null,
    newTeamId: team.id,
    newSupplierId: team.supplierId,
    newStart: startDate,
    newEnd: endDate,
    durationDays: input.durationDays,
    preserveType: row.category ?? "",
  });
  if (patch.touchMainProject) {
    throw new AppError("Invariant violated: the block must not change projects.");
  }

  const ip = await getRequestIp();
  const fakeProjectId = `__avail__${row.id}`;

  try {
    await withPlanningCapacityLock(async () => {
      await prisma.$transaction(async (tx) => {
        await assertTeamCapacityFree(tx, {
          teamId: team.id,
          projectId: fakeProjectId,
          projectCode: row.category || row.reason || "Blocco",
          startDate,
          endDate,
          userId: input.user.id,
          userLabel: input.user.fullName,
          ...capacityExclusionsForTarget({
            targetType: "CAPACITY_BLOCK",
            targetId: row.id,
          }),
        });

        const data = patch.capacityBlockUpdate?.data;
        if (!data) throw new AppError("Block patch is missing.");
        await tx.teamAvailability.update({
          where: { id: row.id },
          data: {
            teamId: data.teamId,
            startDate: data.startDate,
            endDate: data.endDate,
            weekKey: data.weekKey || weekKey(startDate),
            status: "NON_DISPONIBILE",
            category: data.category ?? row.category,
          },
        });

        await recordAudit(tx, {
          userId: input.user.id,
          userLabel: input.user.fullName,
          action: entityMoveAuditAction("CAPACITY_BLOCK"),
          entity: "TeamAvailability",
          entityId: row.id,
          entityLabel: `${team.code} ${row.category || row.reason || "Blocco"}`,
          summary: `MOVE blocco capacità ${row.category || row.reason || ""}: ${formatRange(startDate, endDate)} · ${team.code}`,
          details: {
            targetType: "CAPACITY_BLOCK",
            targetId: row.id,
            previous: {
              teamId: row.teamId,
              startDate: row.startDate.toISOString(),
              endDate: row.endDate.toISOString(),
              category: row.category,
            },
            nuovo: {
              teamId: team.id,
              startDate: startDate.toISOString(),
              endDate: endDate.toISOString(),
              category: row.category,
            },
            motivation: input.motivation,
          },
          ip,
        });
      });
    });
  } catch (error) {
    if (error instanceof PlanningCapacityConflictError) {
      throw error;
    }
    throw error;
  }

  revalidateCapacitySurfaces(null);
  return {
    parentProjectId: null,
    label:
      (row.category ? capacityBlockLabel(row.category) : "") ||
      row.reason ||
      "Capacity block",
    auditAction: entityMoveAuditAction("CAPACITY_BLOCK"),
  };
}
