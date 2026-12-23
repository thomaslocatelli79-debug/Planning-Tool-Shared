"use server";

/**
 * Server action dei problemi operativi.
 * La segnalazione richiede pochi campi: categoria, gravita' e descrizione.
 */
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireActionUser, denyInstallerOperationalWrite } from "@/lib/auth/guard";
import { isInstallerRole } from "@/lib/domain/enums";
import {
  ISSUE_CATEGORY_LABELS,
  ISSUE_SEVERITY_LABELS,
  ISSUE_STATUS_LABELS,
} from "@/lib/domain/labels";
import { asIssueCategory, asIssueSeverity, asIssueStatus } from "@/lib/domain/coerce";
import {
  actionOk,
  AppError,
  NotFoundError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { recordAudit } from "@/lib/services/audit";
import { notifyCompanySide, notifyRoles } from "@/lib/services/notifications";
import { loadProjectForUser, refreshProjectPages } from "@/lib/services/project-access";
import { formToObject, issueSchema, issueUpdateSchema } from "@/lib/validation/schemas";

export async function createIssueAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("problemi.crea");
    denyInstallerOperationalWrite(user);
    const data = issueSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);

    await prisma.$transaction(async (tx) => {
      const issue = await tx.issue.create({
        data: {
          projectId: project.id,
          teamId: data.teamId ?? project.assignedTeamId,
          category: data.category,
          severity: data.severity,
          description: data.description,
          occurredAt: data.occurredAt ?? new Date(),
          responsibility: data.responsibility,
          ownerName: data.ownerName ?? null,
          requiredAction: data.requiredAction ?? null,
          dueDate: data.dueDate ?? null,
          impactsPlanning: data.impactsPlanning,
          proposedNewDate: data.proposedNewDate ?? null,
          planningImpact: data.impactsPlanning ? "REPLAN" : "NONE",
          createdById: user.id,
        },
      });

      if (data.impactsPlanning) {
        // La pianificazione viene marcata "a rischio" e serve una decisione.
        await tx.project.update({
          where: { id: project.id },
          data: { lastPostponeReason: data.description.slice(0, 150) },
        });

        await notifyCompanySide(tx, {
          plannerId: project.plannerId,
          excludeUserId: user.id,
          payload: {
            type: "PROBLEMA_APERTO",
            title: `Problema con impatto sulla pianificazione: ${project.code}`,
            body: `${ISSUE_CATEGORY_LABELS[asIssueCategory(data.category)]} - ${data.description.slice(0, 120)}`,
            severity: "BLOCCO",
            projectId: project.id,
            issueId: issue.id,
            link: `/commesse/${project.id}?sezione=problemi`,
          },
        });
      } else {
        await notifyCompanySide(tx, {
          plannerId: project.plannerId,
          excludeUserId: user.id,
          payload: {
            type: "PROBLEMA_APERTO",
            title: `Nuovo problema su ${project.code}`,
            body: ISSUE_CATEGORY_LABELS[asIssueCategory(data.category)],
            severity: "AVVISO",
            projectId: project.id,
            issueId: issue.id,
            link: `/commesse/${project.id}?sezione=problemi`,
          },
        });
      }

      if (!isInstallerRole(user.role)) {
        await notifyRoles(tx, {
          roles: ["INSTALLATORE"],
          supplierId: project.supplierId,
          excludeUserId: user.id,
          payload: {
            type: "PROBLEMA_APERTO",
            title: `Problema segnalato su ${project.code}`,
            body: ISSUE_CATEGORY_LABELS[asIssueCategory(data.category)],
            severity: "AVVISO",
            projectId: project.id,
            issueId: issue.id,
            link: `/commesse/${project.id}?sezione=problemi`,
          },
        });
      }

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "SEGNALAZIONE_PROBLEMA",
        entity: "Issue",
        entityId: issue.id,
        entityLabel: project.code,
        summary: `${ISSUE_CATEGORY_LABELS[asIssueCategory(data.category)]} (${ISSUE_SEVERITY_LABELS[asIssueSeverity(data.severity)]})`,
        details: { impattaPianificazione: data.impactsPlanning },
      });
    });

    refreshProjectPages(project.id);
    revalidatePath("/problemi");
    return actionOk("Issue reported.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function updateIssueAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("problemi.gestisci");
    denyInstallerOperationalWrite(user);
    const data = issueUpdateSchema.parse(formToObject(formData));

    const issue = await prisma.issue.findFirst({
      where: { id: data.issueId, deletedAt: null },
      include: { project: { select: { id: true, code: true, plannerId: true, supplierId: true } } },
    });
    if (!issue) throw new NotFoundError("The issue no longer exists.");

    await loadProjectForUser(user, issue.projectId);

    if (data.status === "RISOLTO" && !data.resolutionCategory && !data.resolutionNote) {
      throw new AppError("Select how it was resolved.", {
        fieldErrors: { resolutionCategory: "Resolution category is required." },
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.issue.update({
        where: { id: issue.id },
        data: {
          status: data.status,
          resolutionCategory:
            data.resolutionCategory ?? issue.resolutionCategory,
          resolutionNote: data.resolutionNote ?? issue.resolutionNote,
          ownerName: data.ownerName ?? issue.ownerName,
          dueDate: data.dueDate ?? issue.dueDate,
          resolvedAt: data.status === "RISOLTO" ? new Date() : null,
          resolvedById: data.status === "RISOLTO" ? user.id : null,
        },
      });

      if (data.status === "RISOLTO") {
        await notifyRoles(tx, {
          roles: ["INSTALLATORE"],
          supplierId: issue.project.supplierId,
          excludeUserId: user.id,
          payload: {
            type: "PROBLEMA_RISOLTO",
            title: `Problema risolto su ${issue.project.code}`,
            body: data.resolutionNote ?? null,
            projectId: issue.projectId,
            issueId: issue.id,
            link: `/commesse/${issue.projectId}?sezione=problemi`,
          },
        });
      }

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "AGGIORNAMENTO_PROBLEMA",
        entity: "Issue",
        entityId: issue.id,
        entityLabel: issue.project.code,
        summary: `Stato problema: ${ISSUE_STATUS_LABELS[asIssueStatus(data.status)]}`,
      });
    });

    refreshProjectPages(issue.projectId);
    revalidatePath("/problemi");
    return actionOk(`Issue updated: ${ISSUE_STATUS_LABELS[asIssueStatus(data.status)]}.`);
  } catch (error) {
    return toActionResult(error);
  }
}
