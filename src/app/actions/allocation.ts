"use server";

/**
 * Allocazioni planning: rimozione e (via CAMBIA) aggiunta risorsa / merge.
 * Stesso lock capacità e stesso motore di applyPlan/releasePlan.
 */
import { prisma } from "@/lib/db";
import { requireActionUser, denyInstallerOperationalWrite } from "@/lib/auth/guard";
import { can } from "@/lib/domain/permissions";
import { canUseCambiaPlanning } from "@/lib/domain/replanning";
import {
  getRemovePlanningReason,
} from "@/lib/domain/planning-allocation";
import {
  actionOk,
  AppError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { withPlanningCapacityLock } from "@/lib/services/capacity-guard";
import { loadProjectForUser, refreshProjectPages } from "@/lib/services/project-access";
import { releasePlan } from "@/app/actions/planning";
import { formToObject, removePlanningSchema } from "@/lib/validation/schemas";

export async function removePlanningAllocationAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("pianificazione.modifica");
    denyInstallerOperationalWrite(user);
    const data = removePlanningSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);

    if (
      !canUseCambiaPlanning({
        role: user.role,
        permissionModifica: can(user.role, "pianificazione.modifica"),
        plannerId: project.plannerId,
        userId: user.id,
      })
    ) {
      throw new AppError("You are not allowed to remove the planning.", {
        code: "FORBIDDEN",
      });
    }

    const reason = getRemovePlanningReason(data.reasonCode);
    if (!reason) {
      throw new AppError("Select a reason for the removal.");
    }
    if ("requiresText" in reason && reason.requiresText && !data.note?.trim()) {
      throw new AppError("Specify the reason (Other).", {
        fieldErrors: { note: "This field is required." },
      });
    }

    const assignment = await prisma.planningAssignment.findFirst({
      where: {
        projectId: project.id,
        status: "ATTIVA",
        deletedAt: null,
        ...(data.assignmentId ? { id: data.assignmentId } : {}),
      },
    });
    if (!assignment) {
      throw new AppError("There is no active planning to remove.");
    }

    await withPlanningCapacityLock(async () => {
      await prisma.$transaction(async (tx) => {
        await releasePlan({
          tx,
          user,
          projectId: project.id,
          projectCode: project.code,
          assignmentId: assignment.id,
          reasonCode: reason.code,
          note: data.note?.trim() || null,
        });
      });
    });

    refreshProjectPages(project.id);
    return actionOk(
      "Planning removed. The project stays on the register; the capacity is free.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}
