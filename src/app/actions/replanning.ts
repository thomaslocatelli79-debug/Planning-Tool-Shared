"use server";

/**
 * CAMBIA PLANNING — ripianificazione ufficiale controllata.
 * Riusa applyPlan + withPlanningCapacityLock (nessun secondo algoritmo).
 */
import { prisma } from "@/lib/db";
import { requireActionUser, type CurrentUser } from "@/lib/auth/guard";
import type { Check } from "@/lib/domain/conflicts";
import { can } from "@/lib/domain/permissions";
import {
  canUseCambiaPlanning,
  CUSTOMER_STATUS_AFTER_REPLAN,
  getReplanningCause,
  causeCreatesIssue,
  isMaterialPlanningChange,
} from "@/lib/domain/replanning";
import { shouldPreserveLifecycle } from "@/lib/domain/planning-allocation";
import { isCustomerAccepted } from "@/lib/domain/customer-communication";
import { evaluateOverride } from "@/lib/domain/override";
import {
  formatMultiTeamConflictMessage,
  isDateOrDurationChange,
  needsMultiTeamSyncChoice,
  parseSelectedAssignmentIds,
  resolveSyncTargets,
  siblingChoiceLabel,
  type SiblingAllocation,
  type TeamSyncScope,
} from "@/lib/domain/team-sync";
import { formatDay, formatRange, inclusiveDays, toDay, addDays } from "@/lib/utils/dates";
import {
  actionOk,
  AppError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import {
  findTeamCapacityConflict,
  PlanningCapacityConflictError,
  withPlanningCapacityLock,
} from "@/lib/services/capacity-guard";
import {
  describeConflictWithAlternatives,
  findAlternativeTeams,
  findNextAvailableSlot,
} from "@/lib/services/replanning-capacity";
import { notifyCompanySide, notifyRoles } from "@/lib/services/notifications";
import { recordAudit } from "@/lib/services/audit";
import { loadProjectForUser, refreshProjectPages } from "@/lib/services/project-access";
import { loadProjectDetail, runChecksForCandidate } from "@/lib/services/project-context";
import { applyPlan } from "@/app/actions/planning";
import {
  changePlanningSchema,
  formToObject,
  previewReplanningSchema,
} from "@/lib/validation/schemas";
import {
  capacityExclusionsForTarget,
  isPlanningEntityType,
  isSecondaryPlanningEntity,
  planningMoveRoute,
} from "@/lib/domain/planning-entity";
import { dispatchPlanningMove } from "@/lib/services/planning-entity-move";

function assertBlocksResolved(
  checks: Check[],
  user: CurrentUser,
  overrideReason: string | null | undefined,
): { overridden: boolean } {
  const decision = evaluateOverride({
    checks,
    role: user.role,
    reason: overrideReason,
  });
  if (decision.outcome === "NEGATO_PERMESSO") {
    throw new AppError(decision.message, { code: "BLOCCHI_PRESENTI" });
  }
  if (decision.outcome === "MOTIVAZIONE_MANCANTE") {
    throw new AppError(decision.message, { code: "OVERRIDE_MOTIVAZIONE" });
  }
  return { overridden: decision.overridden };
}

export type ReplanningConflictPayload = {
  code: "CONFLITTO_PIANIFICAZIONE";
  message: string;
  conflict: {
    teamCode: string;
    teamName: string;
    conflictingProjectCode: string;
    startDate: string;
    endDate: string;
  };
  firstFreeSameTeam: {
    startDate: string;
    endDate: string;
  } | null;
  alternativeTeams: Array<{
    teamId: string;
    teamCode: string;
    teamName: string;
    startDate: string;
    endDate: string;
    sameSupplier: boolean;
  }>;
};

function conflictPayload(
  err: PlanningCapacityConflictError,
  extras: Awaited<ReturnType<typeof describeConflictWithAlternatives>>,
): ReplanningConflictPayload {
  return {
    code: "CONFLITTO_PIANIFICAZIONE",
    message: err.message,
    conflict: {
      teamCode: err.conflict.teamCode,
      teamName: err.conflict.teamName,
      conflictingProjectCode: err.conflict.conflictingProjectCode,
      startDate: formatDay(err.conflict.startDate),
      endDate: formatDay(err.conflict.endDate),
    },
    firstFreeSameTeam: extras.firstFreeSameTeam
      ? {
          startDate: formatDay(extras.firstFreeSameTeam.startDate),
          endDate: formatDay(extras.firstFreeSameTeam.endDate),
        }
      : null,
    alternativeTeams: extras.alternativeTeams.map((t) => ({
      teamId: t.teamId,
      teamCode: t.teamCode,
      teamName: t.teamName,
      startDate: formatDay(t.startDate),
      endDate: formatDay(t.endDate),
      sameSupplier: t.sameSupplier,
    })),
  };
}

function resolveEndDate(
  startDate: Date,
  endDate: Date | undefined,
  durationDays: number | undefined,
): { end: Date; duration: number } {
  if (endDate) {
    return {
      end: toDay(endDate),
      duration: durationDays ?? inclusiveDays(startDate, endDate),
    };
  }
  const duration = Math.max(1, durationDays ?? 1);
  return {
    end: addDays(toDay(startDate), Math.ceil(duration) - 1),
    duration,
  };
}

/** Anteprima conflitti + alternative senza salvare. */
export async function previewReplanningAction(
  input: unknown,
): Promise<
  | { ok: true; free: true }
  | { ok: true; free: false; conflict: ReplanningConflictPayload }
  | { ok: false; error: string }
> {
  try {
    const user = await requireActionUser("pianificazione.modifica");
    const data = previewReplanningSchema.parse(input);
    const targetType = data.targetType ?? "MAIN_ASSIGNMENT";
    const targetId = (data.targetId || "").trim();
    const exclusions = capacityExclusionsForTarget({
      targetType,
      targetId,
    });

    const project =
      targetType === "CAPACITY_BLOCK"
        ? null
        : await loadProjectForUser(user, data.projectId);

    if (
      !canUseCambiaPlanning({
        role: user.role,
        permissionModifica: can(user.role, "pianificazione.modifica"),
        plannerId: project?.plannerId ?? null,
        userId: user.id,
      })
    ) {
      return { ok: false, error: "You are not allowed to change the planning." };
    }

    const startDate = toDay(data.startDate);
    const { end, duration } = resolveEndDate(
      startDate,
      data.endDate,
      data.durationDays,
    );

    const conflict = await findTeamCapacityConflict(prisma, {
      teamId: data.teamId,
      projectId: project?.id ?? data.projectId,
      startDate,
      endDate: end,
      ...exclusions,
    });

    if (!conflict) return { ok: true, free: true };

    const extras = await describeConflictWithAlternatives(prisma, {
      conflict,
      projectId: project?.id ?? data.projectId,
      supplierId: project?.supplierId ?? user.supplierId,
      teamId: data.teamId,
      requestedStart: startDate,
      durationDays: duration,
      technicians: data.technicians ?? project?.technicians ?? 2,
      ...exclusions,
    });

    return {
      ok: true,
      free: false,
      conflict: conflictPayload(
        new PlanningCapacityConflictError(conflict),
        extras,
      ),
    };
  } catch (error) {
    const result = toActionResult(error);
    return { ok: false, error: result.message };
  }
}

export async function changePlanningAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("pianificazione.modifica");
    const data = changePlanningSchema.parse(formToObject(formData));
    const targetType = isPlanningEntityType(data.targetType)
      ? data.targetType
      : "MAIN_ASSIGNMENT";
    const targetId = (data.targetId || data.assignmentId || "").trim();
    if (planningMoveRoute(targetType) === "SECONDARY" && !targetId) {
      throw new AppError("Specify the planning item to move.", {
        code: "TARGET_MANCANTE",
      });
    }

    const cause = getReplanningCause(data.reasonCode);
    if (!cause) {
      throw new AppError("Select a valid replanning cause.");
    }
    if ("requiresText" in cause && cause.requiresText && !data.reasonOther?.trim()) {
      throw new AppError("Specify the cause (Other).", {
        fieldErrors: { reasonOther: "This field is required." },
      });
    }

    if (isSecondaryPlanningEntity(targetType)) {
      if (
        !canUseCambiaPlanning({
          role: user.role,
          permissionModifica: can(user.role, "pianificazione.modifica"),
          plannerId: null,
          userId: user.id,
        })
      ) {
        throw new AppError("You are not allowed to change the official planning.", {
          code: "FORBIDDEN",
        });
      }
      const startDate = toDay(data.startDate);
      const { end, duration: durationDays } = resolveEndDate(
        startDate,
        data.endDate,
        data.durationDays,
      );
      const motivation = [
        cause.label,
        data.reasonOther?.trim() ? `Dettaglio: ${data.reasonOther.trim()}` : null,
        data.note?.trim() ? `Nota: ${data.note.trim()}` : null,
      ]
        .filter(Boolean)
        .join(" — ");
      try {
        const dispatched = await dispatchPlanningMove({
          user,
          targetType,
          targetId,
          teamId: data.teamId,
          startDate,
          endDate: end,
          durationDays,
          technicians: data.technicians,
          motivation,
          allocationMode: data.allocationMode ?? "MOVE",
        });
        if (dispatched.route !== "SECONDARY") {
          throw new AppError("An intervention target was expected.");
        }
        return actionOk(
          `${dispatched.result.label} updated. The main project was not changed.`,
        );
      } catch (error) {
        if (error instanceof PlanningCapacityConflictError) {
          const extras = await describeConflictWithAlternatives(prisma, {
            conflict: error.conflict,
            projectId: data.projectId,
            supplierId: user.supplierId,
            teamId: data.teamId,
            requestedStart: startDate,
            durationDays,
            technicians: Math.max(1, data.technicians ?? 1),
            ...capacityExclusionsForTarget({ targetType, targetId }),
          });
          return {
            ok: false,
            message: error.message,
            code: "CONFLITTO_PIANIFICAZIONE",
            details: conflictPayload(error, extras),
          };
        }
        throw error;
      }
    }

    const project = await loadProjectForUser(user, data.projectId);

    if (
      !canUseCambiaPlanning({
        role: user.role,
        permissionModifica: can(user.role, "pianificazione.modifica"),
        plannerId: project.plannerId,
        userId: user.id,
      })
    ) {
      throw new AppError("You are not allowed to change the official planning.", {
        code: "FORBIDDEN",
      });
    }

    const assignment = await prisma.planningAssignment.findFirst({
      where: {
        projectId: project.id,
        status: "ATTIVA",
        deletedAt: null,
        ...(data.assignmentId || targetId
          ? { id: data.assignmentId || targetId }
          : {}),
      },
      include: { team: true },
    });
    if (!assignment) {
      throw new AppError("There is no official planning to change.");
    }

    const startDate = toDay(data.startDate);
    const { end, duration: durationDays } = resolveEndDate(
      startDate,
      data.endDate,
      data.durationDays,
    );
    const technicians = data.technicians ?? assignment.technicians;
    const allocationMode = data.allocationMode ?? "MOVE";
    const allowSameDayMerge =
      allocationMode === "SAME_DAY_MERGE" ||
      data.authorizeSameDayMerge === "1" ||
      data.authorizeSameDayMerge === "true";

    const siblingRows = await prisma.planningAssignment.findMany({
      where: {
        projectId: project.id,
        status: "ATTIVA",
        deletedAt: null,
      },
      include: {
        team: {
          include: { supplier: { select: { id: true, name: true } } },
        },
      },
      orderBy: { createdAt: "asc" },
    });
    const siblings: SiblingAllocation[] = siblingRows.map((row) => ({
      id: row.id,
      teamId: row.teamId,
      teamCode: row.team.code,
      teamName: row.team.name,
      supplierId: row.team.supplierId,
      supplierName: row.team.supplier?.name ?? null,
      startDate: row.startDate,
      endDate: row.endDate,
      durationDays: row.durationDays,
      technicians: row.technicians,
      allocationKind: row.allocationKind,
    }));
    const dateOrDurationChanged = isDateOrDurationChange({
      oldStart: assignment.startDate,
      oldEnd: assignment.endDate,
      oldDuration: assignment.durationDays,
      newStart: startDate,
      newEnd: end,
      newDuration: durationDays,
    });
    const requiresSyncChoice = needsMultiTeamSyncChoice({
      allocationMode,
      siblingCount: siblings.length,
      dateOrDurationChanged,
    });
    if (requiresSyncChoice && !data.syncScope) {
      throw new AppError(
        `This project is also assigned to:\n${siblings
          .filter((row) => row.id !== assignment.id)
          .map((row) => `- ${siblingChoiceLabel(row)}`)
          .join("\n")}\n\nChoose whether to apply the same changes to the other crews, only to this one, or cancel.`,
        { code: "SCELTA_SYNC_SQUADRE" },
      );
    }
    const syncScope: TeamSyncScope =
      (data.syncScope as TeamSyncScope | undefined) ?? "CURRENT";
    const syncTargets = requiresSyncChoice
      ? resolveSyncTargets({
          scope: syncScope,
          currentId: assignment.id,
          siblings,
          selectedIds: parseSelectedAssignmentIds(data.syncAssignmentIds),
        })
      : siblings.filter((row) => row.id === assignment.id);
    if (syncTargets.length === 0) {
      throw new AppError("Select at least the current crew.");
    }

    const preserveLifecycle = shouldPreserveLifecycle({
      isPreplanning: project.isPreplanning,
      planningStatus: project.planningStatus,
      projectStatus: project.status,
    });
    const recordIssue = causeCreatesIssue(cause.code);

    const material = isMaterialPlanningChange({
      oldStart: assignment.startDate,
      oldEnd: assignment.endDate,
      oldTeamId: assignment.teamId,
      oldDuration: assignment.durationDays,
      newStart: startDate,
      newEnd: end,
      newTeamId: data.teamId,
      newDuration: durationDays,
    });

    const detail = await loadProjectDetail(project.id);
    const checks = await runChecksForCandidate({
      project: detail,
      candidate: {
        teamId: data.teamId,
        startDate,
        endDate: end,
        technicians,
        durationDays,
      },
      allowSameDayMerge,
    });
    const { overridden } = assertBlocksResolved(
      checks,
      user,
      data.overrideReason,
    );

    const motivation = [
      cause.label,
      data.reasonOther?.trim() ? `Dettaglio: ${data.reasonOther.trim()}` : null,
      data.note?.trim() ? `Nota: ${data.note.trim()}` : null,
    ]
      .filter(Boolean)
      .join(" — ");

    try {
      await withPlanningCapacityLock(async () => {
        const preConflicts = [];
        for (const target of syncTargets) {
          const teamId = target.id === assignment.id ? data.teamId : target.teamId;
          const conflict = await findTeamCapacityConflict(prisma, {
            teamId,
            projectId: project.id,
            startDate,
            endDate: end,
          });
          if (conflict) {
            preConflicts.push({
              teamId: conflict.teamId,
              teamCode: conflict.teamCode,
              teamName: conflict.teamName,
              startDate: conflict.startDate,
              endDate: conflict.endDate,
              reason:
                conflict.kind === "INDISPONIBILITA"
                  ? `indisponibilità / ${conflict.conflictingProjectCode}`
                  : `già occupata su ${conflict.conflictingProjectCode}`,
              conflictingProjectCode: conflict.conflictingProjectCode,
            });
          }
        }
        if (preConflicts.length > 0) {
          throw new AppError(formatMultiTeamConflictMessage(preConflicts), {
            code: "CONFLITTO_PIANIFICAZIONE_MULTI",
          });
        }

        await prisma.$transaction(async (tx) => {
          let linkedIssueId: string | null = data.existingIssueId ?? null;
          const resolutionCategory = data.resolutionCategory?.trim() || null;
          const resolutionNote = data.resolutionNote?.trim() || null;
          const resolutionText = [
            resolutionCategory
              ? `Risoluzione: ${resolutionCategory}`
              : null,
            resolutionNote,
            motivation,
          ]
            .filter(Boolean)
            .join(" — ");

          if (recordIssue) {
            if (linkedIssueId) {
              const existing = await tx.issue.findFirst({
                where: {
                  id: linkedIssueId,
                  projectId: project.id,
                  deletedAt: null,
                },
              });
              if (!existing) {
                throw new AppError("Linked issue not found.");
              }
              await tx.issue.update({
                where: { id: existing.id },
                data: {
                  impactsPlanning: true,
                  planningImpact: "REPLAN",
                  proposedNewDate: startDate,
                  ...(resolutionCategory
                    ? {
                        status: "RISOLTO",
                        resolutionCategory,
                        resolutionNote: resolutionText,
                        resolvedAt: new Date(),
                        resolvedById: user.id,
                      }
                    : {
                        status:
                          existing.status === "RISOLTO" ||
                          existing.status === "ANNULLATO"
                            ? "APERTO"
                            : existing.status,
                      }),
                },
              });
            } else {
              const openSame = await tx.issue.findFirst({
                where: {
                  projectId: project.id,
                  deletedAt: null,
                  status: { in: ["APERTO", "IN_GESTIONE"] },
                  category: cause.issueCategory,
                  impactsPlanning: true,
                },
                orderBy: { createdAt: "desc" },
              });
              if (openSame) {
                linkedIssueId = openSame.id;
                await tx.issue.update({
                  where: { id: openSame.id },
                  data: {
                    planningImpact: "REPLAN",
                    proposedNewDate: startDate,
                    ...(resolutionCategory
                      ? {
                          status: "RISOLTO",
                          resolutionCategory,
                          resolutionNote: resolutionText,
                          resolvedAt: new Date(),
                          resolvedById: user.id,
                        }
                      : {
                          description: `${openSame.description}\n[Ripianificazione] ${motivation}`,
                        }),
                  },
                });
              } else if (!resolutionCategory) {
                const issue = await tx.issue.create({
                  data: {
                    projectId: project.id,
                    teamId: data.teamId,
                    category: cause.issueCategory,
                    severity: "MEDIA",
                    description: `Ripianificazione: ${motivation}`,
                    occurredAt: new Date(),
                    responsibility: "AZIENDA",
                    impactsPlanning: true,
                    planningImpact: "REPLAN",
                    proposedNewDate: startDate,
                    requiredAction: "Aggiornare planning e riconfermare cliente",
                    createdById: user.id,
                  },
                });
                linkedIssueId = issue.id;
              } else {
                const issue = await tx.issue.create({
                  data: {
                    projectId: project.id,
                    teamId: data.teamId,
                    category: cause.issueCategory,
                    severity: "MEDIA",
                    description: `Ripianificazione: ${motivation}`,
                    occurredAt: new Date(),
                    responsibility: "AZIENDA",
                    impactsPlanning: true,
                    planningImpact: "REPLAN",
                    proposedNewDate: startDate,
                    status: "RISOLTO",
                    resolutionCategory,
                    resolutionNote: resolutionText,
                    resolvedAt: new Date(),
                    resolvedById: user.id,
                    createdById: user.id,
                  },
                });
                linkedIssueId = issue.id;
              }
            }
          } else {
            linkedIssueId = null;
          }

          const oldTeamLabel = assignment.team
            ? `${assignment.team.code} - ${assignment.team.name}`
            : null;

          const wasCustomerAccepted = isCustomerAccepted(
            project.customerCommunicationStatus,
          );

          if (project.greenLight || project.status === "GREEN_LIGHT") {
            await tx.project.update({
              where: { id: project.id },
              data: {
                greenLight: false,
                greenLightForced: false,
                greenLightReason: null,
                greenLightAt: null,
                greenLightById: null,
              },
            });
          }

          const orderedTargets =
            allocationMode === "ADD_RESOURCE"
              ? []
              : [...syncTargets].sort((a, b) => {
                  const aPrimary =
                    a.id === assignment.id || a.allocationKind !== "ADDITIONAL"
                      ? 1
                      : 0;
                  const bPrimary =
                    b.id === assignment.id || b.allocationKind !== "ADDITIONAL"
                      ? 1
                      : 0;
                  return aPrimary - bPrimary;
                });

          if (allocationMode === "ADD_RESOURCE") {
            await applyPlan({
              tx,
              user,
              projectId: project.id,
              projectCode: project.code,
              teamId: data.teamId,
              startDate,
              endDate: end,
              technicians,
              durationDays,
              confirmedByCompany: !preserveLifecycle,
              confirmedBySupplier: material
                ? false
                : assignment.confirmedBySupplier,
              label: "Aggiunta squadra / risorsa",
              changeType: "PLANNING_ADD_RESOURCE",
              motivation,
              skipCapacityAssert: false,
              previous: {
                startDate: assignment.startDate,
                endDate: assignment.endDate,
                durationDays: assignment.durationDays,
                teamId: assignment.teamId,
                teamLabel: oldTeamLabel,
              },
              reasonCode: cause.code,
              note: data.note?.trim() || null,
              linkedIssueId,
              allocationMode: "ADD_RESOURCE",
              replaceAssignmentId: null,
              preserveLifecycle,
              allowSameDayMerge,
              allocationKind: "ADDITIONAL",
            });
          } else {
            for (const target of orderedTargets) {
              const teamId =
                target.id === assignment.id ? data.teamId : target.teamId;
              const targetTechs =
                target.id === assignment.id ? technicians : target.technicians;
              await applyPlan({
                tx,
                user,
                projectId: project.id,
                projectCode: project.code,
                teamId,
                startDate,
                endDate: end,
                technicians: targetTechs,
                durationDays,
                confirmedByCompany: !preserveLifecycle,
                confirmedBySupplier: material
                  ? false
                  : assignment.confirmedBySupplier,
                label: allowSameDayMerge
                  ? "Unione attività stesso giorno"
                  : syncTargets.length > 1
                    ? "Cambio planning (sync squadre)"
                    : "Cambio planning ufficiale",
                changeType: allowSameDayMerge
                  ? "PLANNING_SAME_DAY_MERGE"
                  : "PLANNING_CHANGED",
                motivation,
                skipCapacityAssert: false,
                previous: {
                  startDate: target.startDate,
                  endDate: target.endDate,
                  durationDays: target.durationDays,
                  teamId: target.teamId,
                  teamLabel: `${target.teamCode} - ${target.teamName}`,
                },
                reasonCode: cause.code,
                note: data.note?.trim() || null,
                linkedIssueId,
                allocationMode: "REPLACE",
                replaceAssignmentId: target.id,
                preserveLifecycle,
                allowSameDayMerge,
                allocationKind:
                  target.allocationKind === "ADDITIONAL"
                    ? "ADDITIONAL"
                    : "PRIMARY",
              });
            }

            const primaryTarget =
              orderedTargets.find((row) => row.allocationKind !== "ADDITIONAL") ??
              orderedTargets.find((row) => row.id === assignment.id) ??
              orderedTargets[orderedTargets.length - 1];
            if (primaryTarget) {
              const primaryTeamId =
                primaryTarget.id === assignment.id
                  ? data.teamId
                  : primaryTarget.teamId;
              await tx.project.update({
                where: { id: project.id },
                data: { assignedTeamId: primaryTeamId },
              });
            }
          }

          await recordAudit(tx, {
            userId: user.id,
            userLabel: user.fullName,
            action: "PLANNING_TEAM_SYNC",
            entity: "Project",
            entityId: project.id,
            entityLabel: project.code,
            summary:
              syncTargets.length > 1
                ? `Sync multi-squadra (${syncScope}) su ${project.code}`
                : `Modifica solo squadra corrente su ${project.code}`,
            details: {
              scelta: syncTargets.length > 1 ? syncScope : "CURRENT",
              allocationIds: syncTargets.map((row) => row.id),
              teamLabels: syncTargets.map((row) => siblingChoiceLabel(row)),
              precedente: {
                startDate: assignment.startDate.toISOString(),
                endDate: assignment.endDate.toISOString(),
                durationDays: assignment.durationDays,
                teamId: assignment.teamId,
              },
              nuovo: {
                startDate: startDate.toISOString(),
                endDate: end.toISOString(),
                durationDays,
                teamId: data.teamId,
              },
            },
          });

          const needsCustomerReconfirm =
            !preserveLifecycle &&
            material &&
            (wasCustomerAccepted ||
              project.customerCommunicationStatus === "ACCETTATO" ||
              project.customerCommunicationStatus === "DA_RICONFERMARE");

          if (preserveLifecycle) {
            await tx.project.update({
              where: { id: project.id },
              data: {
                lastPostponeReason: motivation,
                ...(allocationMode === "ADD_RESOURCE"
                  ? {}
                  : { installerNotConfirmedFlag: project.installerNotConfirmedFlag }),
              },
            });
          } else {
            await tx.project.update({
              where: { id: project.id },
              data: {
                postponementCount: { increment: 1 },
                lastPostponeReason: motivation,
                greenLight: false,
                greenLightForced: false,
                status:
                  project.status === "IN_CORSO" ? "IN_CORSO" : "CONFERMATA",
                ...(needsCustomerReconfirm
                  ? {
                      customerCommunicationStatus: CUSTOMER_STATUS_AFTER_REPLAN,
                      customerCommunicationNote:
                        "Riconfermare nuova data con il cliente",
                      customerCommunicationDate: new Date(),
                      customerCommunicationById: user.id,
                    }
                  : {}),
                ...(material ? { installerNotConfirmedFlag: true } : {}),
              },
            });
          }

          await notifyCompanySide(tx, {
            excludeUserId: user.id,
            plannerId: project.plannerId,
            payload: {
              type: "DATA_CAMBIATA",
              title: `Nuova data da riconfermare al cliente — ${project.code}`,
              body: `Planning modificato: ${formatRange(startDate, end)}. Causa: ${cause.label}.`,
              severity: "AVVISO",
              projectId: project.id,
              link: `/commesse/${project.id}?sezione=operativa`,
            },
          });

          await notifyRoles(tx, {
            roles: ["INSTALLATORE"],
            supplierId: project.supplierId,
            excludeUserId: user.id,
            payload: {
              type: "DATA_CAMBIATA",
              title: `Pianificazione modificata — verifica richiesta (${project.code})`,
              body: `Nuovo periodo: ${formatRange(startDate, end)}.`,
              severity: "AVVISO",
              projectId: project.id,
              link: `/commesse/${project.id}`,
            },
          });
        });
      });
    } catch (error) {
      if (error instanceof PlanningCapacityConflictError) {
        const extras = await describeConflictWithAlternatives(prisma, {
          conflict: error.conflict,
          projectId: project.id,
          supplierId: project.supplierId,
          teamId: data.teamId,
          requestedStart: startDate,
          durationDays,
          technicians,
        });
        return {
          ok: false,
          message: error.message,
          code: "CONFLITTO_PIANIFICAZIONE",
          details: conflictPayload(error, extras),
        };
      }
      throw error;
    }

    refreshProjectPages(project.id);
    return actionOk(
      overridden
        ? "Planning updated with a reasoned override. Check the reconfirmations."
        : "Planning updated. The history and the issue have been recorded.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}

export async function suggestReplanningSlotsAction(input: unknown) {
  try {
    const user = await requireActionUser("pianificazione.modifica");
    const data = previewReplanningSchema.parse(input);
    const project = await loadProjectForUser(user, data.projectId);
    const startDate = toDay(data.startDate);
    const { duration } = resolveEndDate(
      startDate,
      data.endDate,
      data.durationDays,
    );

    const firstFree = await findNextAvailableSlot(prisma, {
      teamId: data.teamId,
      projectId: project.id,
      requestedStart: startDate,
      durationDays: duration,
    });
    const alts = await findAlternativeTeams(prisma, {
      projectId: project.id,
      supplierId: project.supplierId,
      excludeTeamId: data.teamId,
      requestedStart: startDate,
      durationDays: duration,
      technicians: data.technicians ?? project.technicians ?? 2,
    });

    return {
      ok: true as const,
      firstFreeSameTeam: firstFree
        ? {
            startDate: formatDay(firstFree.startDate),
            endDate: formatDay(firstFree.endDate),
          }
        : null,
      alternativeTeams: alts.map((t) => ({
        teamId: t.teamId,
        teamCode: t.teamCode,
        teamName: t.teamName,
        startDate: formatDay(t.startDate),
        endDate: formatDay(t.endDate),
        sameSupplier: t.sameSupplier,
      })),
    };
  } catch (error) {
    const result = toActionResult(error);
    return { ok: false as const, error: result.message };
  }
}
