"use server";

/**
 * Server Actions per Planning Matrix: preplanning rapido, ritorni, preferenze.
 */
import { revalidatePath } from "next/cache";
import { addDays } from "date-fns";
import { z } from "zod";
import { requireActionUser, denyInstallerOperationalWrite } from "@/lib/auth/guard";
import { prisma } from "@/lib/db";
import { isInstallerRole } from "@/lib/domain/enums";
import { mapPreplanningToProjectStatus } from "@/lib/domain/matrix-category";
import { isCustomerOkForConvert } from "@/lib/domain/operational-labels";
import {
  actionOk,
  AppError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { getRequestIp } from "@/lib/request";
import {
  assertProjectVisibleToUser,
  assertTeamVisibleToUser,
  requireSupplierScope,
} from "@/lib/security/scope";
import { recordAudit } from "@/lib/services/audit";
import {
  assertTeamCapacityFree,
  withPlanningCapacityLock,
} from "@/lib/services/capacity-guard";
import { notifyCompanySide, notifyRoles } from "@/lib/services/notifications";
import { toDay, weekKey } from "@/lib/utils/dates";
import {
  CAPACITY_BLOCK_CATEGORY_CODES,
  capacityBlockLabel,
  capacityBlockRequiresText,
} from "@/lib/domain/capacity-blocks";
import {
  canCancelPlannedReturn,
  canRemoveCapacityBlock,
  shouldAnnulLinkedIssue,
} from "@/lib/domain/manual-planning-items";
import { syncProjectCompletion } from "@/lib/services/project-completion";

function revalidateMatrix(projectId?: string) {
  revalidatePath("/planning");
  revalidatePath("/dashboard");
  revalidatePath("/calendario");
  revalidatePath("/da-fare");
  revalidatePath("/commesse");
  if (projectId) revalidatePath(`/commesse/${projectId}`);
}

const quickPreplanningSchema = z.object({
  projectId: z.string().min(1, "Select a project"),
  startDate: z.string().min(1, "Start date is required"),
  durationDays: z.coerce.number().min(0.5).max(60).default(1),
  teamId: z.string().optional().nullable(),
  supplierId: z.string().optional().nullable(),
  note: z.string().max(500).optional().nullable(),
  status: z
    .enum(["BOZZA_PREPLANNING", "PREPLANNED", "DA_CONFERMARE"])
    .default("PREPLANNED"),
  technicians: z.coerce.number().int().min(1).max(20).optional(),
});

export async function createQuickPreplanningAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("preplanning.crea");
    const raw = Object.fromEntries(formData.entries());
    const data = quickPreplanningSchema.parse({
      ...raw,
      teamId:
        raw.teamId === "" || raw.teamId === "DA_ASSEGNARE" ? null : raw.teamId,
    });

    const project = await prisma.project.findFirst({
      where: { id: data.projectId, deletedAt: null },
      select: {
        id: true,
        code: true,
        title: true,
        supplierId: true,
        priority: true,
        customerContacted: true,
        status: true,
      },
    });
    if (!project) throw new AppError("Project not found.");
    await assertProjectVisibleToUser(user, project);

    let supplierId = data.supplierId || project.supplierId || null;
    let technicians = data.technicians ?? 2;

    if (data.teamId) {
      const team = await prisma.team.findFirst({
        where: { id: data.teamId, deletedAt: null },
        select: {
          id: true,
          code: true,
          supplierId: true,
          defaultTechnicians: true,
        },
      });
      if (!team) throw new AppError("Crew not found.");
      await assertTeamVisibleToUser(user, team);
      // Dal calendario (+) la colonna squadra implica il fornitore della squadra.
      supplierId = team.supplierId || supplierId;
      technicians = data.technicians ?? team.defaultTechnicians;
    }

    supplierId = (await requireSupplierScope(user, supplierId)) ?? supplierId;
    if (!supplierId) {
      throw new AppError("Select a supplier for the preplanning.");
    }

    const start = toDay(data.startDate);
    const end = addDays(start, Math.max(0, Math.ceil(data.durationDays) - 1));
    const mapped = mapPreplanningToProjectStatus(data.status);
    const ip = await getRequestIp();

    // Prepianificazione con squadra: riserva HARD (crea assignment ATTIVA).
    const preplanning = await withPlanningCapacityLock(async () =>
    prisma.$transaction(async (tx) => {
      if (data.teamId) {
        await assertTeamCapacityFree(tx, {
          teamId: data.teamId,
          projectId: project.id,
          projectCode: project.code,
          startDate: start,
          endDate: end,
          userId: user.id,
          userLabel: user.fullName,
        });
      }

      const created = await tx.preplanning.create({
        data: {
          projectId: project.id,
          supplierId,
          teamId: data.teamId || null,
          startDate: start,
          endDate: end,
          durationDays: data.durationDays,
          technicians,
          priority: project.priority,
          note: data.note || null,
          status: data.status,
          customerNotContacted: !project.customerContacted,
          installerNotConfirmed: true,
          createdById: user.id,
        },
      });

      await tx.project.update({
        where: { id: project.id },
        data: {
          supplierId,
          assignedTeamId: data.teamId || undefined,
          plannedStart: start,
          plannedEnd: end,
          durationDays: data.durationDays,
          technicians,
          isPreplanning: true,
          planningStatus: mapped.planningStatus,
          status: mapped.status,
          matrixCategory: "PREPLANNING",
          customerNotContactedFlag: !project.customerContacted,
          installerNotConfirmedFlag: true,
          version: { increment: 1 },
        },
      });

      if (data.teamId) {
        await tx.planningAssignment.updateMany({
          where: { projectId: project.id, status: "ATTIVA", deletedAt: null },
          data: { status: "SUPERATA", supersededAt: new Date() },
        });
        await tx.planningAssignment.create({
          data: {
            projectId: project.id,
            teamId: data.teamId,
            startDate: start,
            endDate: end,
            technicians,
            durationDays: data.durationDays,
            status: "ATTIVA",
            confirmedByCompany: false,
            confirmedBySupplier: false,
            note: data.note || "Preplanning",
            createdById: user.id,
          },
        });
      }

      const revCount = await tx.planningRevision.count({
        where: { projectId: project.id },
      });
      await tx.planningRevision.create({
        data: {
          projectId: project.id,
          revisionNumber: revCount + 1,
          label: "Preplanning creato dalla matrice",
          changeType: "PREPLANNING",
          authorLabel: user.fullName,
          teamId: data.teamId || null,
          startDate: start,
          endDate: end,
          technicians,
          durationDays: data.durationDays,
          motivation: data.note || null,
          createdById: user.id,
        },
      });

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "PREPLANNING_CREATO",
        entity: "Preplanning",
        entityId: created.id,
        entityLabel: project.code,
        summary: `Preplanning ${project.code} dal ${data.startDate} (${data.durationDays}g)`,
        ip,
      });

      return created;
    }),
    );

    await notifyRoles(prisma, {
      roles: ["INSTALLATORE"],
      supplierId,
      excludeUserId: user.id,
      payload: {
        type: "PREPLANNING_ASSEGNATO",
        title: `Nuovo preplanning ${project.code}`,
        body: `Periodo indicativo ${data.startDate} · ${data.durationDays} giorni`,
        category: "PREPLANNING",
        priority: "NORMALE",
        projectId: project.id,
        link: `/planning?progetto=${project.id}`,
      },
    });

    revalidateMatrix(project.id);
    void preplanning;
    return actionOk("Preplanning created. The yellow block is on the matrix.");
  } catch (error) {
    return toActionResult(error);
  }
}

const convertSchema = z.object({
  preplanningId: z.string().min(1),
  confirmCustomer: z.string().optional(),
  confirmInstaller: z.string().optional(),
});

export async function convertPreplanningAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("preplanning.converti");
    const data = convertSchema.parse(Object.fromEntries(formData.entries()));

    const pre = await prisma.preplanning.findFirst({
      where: { id: data.preplanningId, deletedAt: null },
      include: {
        project: true,
      },
    });
    if (!pre) throw new AppError("Preplanning not found.");
    await assertProjectVisibleToUser(user, pre.project);
    await requireSupplierScope(user, pre.supplierId);

    const missing: string[] = [];
    if (
      !isCustomerOkForConvert({
        customerCommunicationStatus: pre.project.customerCommunicationStatus,
        customerContacted: pre.project.customerContacted,
        confirmCustomerFlag: data.confirmCustomer,
      })
    ) {
      missing.push("Customer not yet contacted");
    }
    if (!pre.teamId && !pre.project.assignedTeamId) {
      missing.push("Crew not assigned");
    }
    // v4.2+: scheda operativa SoT (niente gate checklist/lift legacy)
    if (pre.project.simplifiedReadinessResult !== "READY") {
      missing.push("Operational Sheet not complete (Ready)");
    }

    if (missing.length > 0) {
      throw new AppError(
        `Conversion is incomplete: ${missing.join("; ")}. Complete the missing points or confirm explicitly.`,
      );
    }

    const teamId = pre.teamId ?? pre.project.assignedTeamId;
    if (!teamId) throw new AppError("A crew is required to confirm.");

    const ip = await getRequestIp();
    await withPlanningCapacityLock(async () => {
    await prisma.$transaction(async (tx) => {
      // Re-check: un altro planner puo' aver occupato lo slot nel frattempo.
      await assertTeamCapacityFree(tx, {
        teamId,
        projectId: pre.projectId,
        projectCode: pre.project.code,
        startDate: pre.startDate,
        endDate: pre.endDate,
        userId: user.id,
        userLabel: user.fullName,
      });

      await tx.preplanning.update({
        where: { id: pre.id },
        data: {
          status: "CONFERMATO",
          convertedAt: new Date(),
          installerNotConfirmed: false,
          customerNotContacted: false,
        },
      });

      await tx.planningAssignment.updateMany({
        where: { projectId: pre.projectId, status: "ATTIVA", deletedAt: null },
        data: { status: "SUPERATA", supersededAt: new Date() },
      });

      await tx.planningAssignment.create({
        data: {
          projectId: pre.projectId,
          teamId,
          startDate: pre.startDate,
          endDate: pre.endDate,
          technicians: pre.technicians,
          durationDays: pre.durationDays,
          status: "ATTIVA",
          confirmedByCompany: true,
          confirmedBySupplier: true,
          note: "Convertito da preplanning",
          createdById: user.id,
        },
      });

      await tx.project.update({
        where: { id: pre.projectId },
        data: {
          isPreplanning: false,
          status: "CONFERMATA",
          planningStatus: "CONFERMATA",
          assignedTeamId: teamId,
          plannedStart: pre.startDate,
          plannedEnd: pre.endDate,
          durationDays: pre.durationDays,
          technicians: pre.technicians,
          confirmedAt: new Date(),
          matrixCategory: "CONFERMATO",
          installerNotConfirmedFlag: false,
          customerNotContactedFlag: false,
          version: { increment: 1 },
        },
      });

      const revCount = await tx.planningRevision.count({
        where: { projectId: pre.projectId },
      });
      await tx.planningRevision.create({
        data: {
          projectId: pre.projectId,
          revisionNumber: revCount + 1,
          label: "Preplanning convertito in confermato",
          changeType: "CONFERMA",
          authorLabel: user.fullName,
          teamId,
          startDate: pre.startDate,
          endDate: pre.endDate,
          technicians: pre.technicians,
          durationDays: pre.durationDays,
          createdById: user.id,
        },
      });

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "PREPLANNING_CONVERTITO",
        entity: "Preplanning",
        entityId: pre.id,
        entityLabel: pre.project.code,
        summary: `Preplanning ${pre.project.code} convertito in confermato`,
        ip,
      });
    });
    });

    await notifyRoles(prisma, {
      roles: ["INSTALLATORE"],
      supplierId: pre.supplierId,
      payload: {
        type: "PROPOSTA_ACCETTATA",
        title: `${pre.project.code} confermato (da preplanning)`,
        category: "PREPLANNING",
        projectId: pre.projectId,
        link: `/planning?progetto=${pre.projectId}`,
      },
    });

    revalidateMatrix(pre.projectId);
    return actionOk("Preplanning converted: the block is now Confirmed (green).");
  } catch (error) {
    return toActionResult(error);
  }
}

const returnSchema = z.object({
  projectId: z.string().min(1),
  type: z.enum(["RITORNO", "SNAG"]),
  reason: z.string().min(2).max(500),
  description: z.string().max(2000).optional().nullable(),
  priority: z.enum(["BASSA", "NORMALE", "ALTA", "CRITICA"]).default("NORMALE"),
  durationDays: z.coerce.number().min(0.5).max(30).default(1),
  technicians: z.coerce.number().int().min(1).max(20).default(1),
  teamId: z.string().optional().nullable(),
  plannedStart: z.string().optional().nullable(),
  issueId: z.string().optional().nullable(),
  internalCost: z.coerce.number().optional().nullable(),
  createProblem: z.string().optional(),
  problemCategory: z.string().optional().nullable(),
});

export async function createReturnVisitAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("ritorni.gestisci");
    denyInstallerOperationalWrite(user);
    const raw = Object.fromEntries(formData.entries());
    const data = returnSchema.parse({
      ...raw,
      teamId: raw.teamId === "" ? null : raw.teamId,
      issueId: raw.issueId === "" ? null : raw.issueId,
      plannedStart: raw.plannedStart === "" ? null : raw.plannedStart,
      internalCost:
        raw.internalCost === "" || raw.internalCost == null
          ? null
          : raw.internalCost,
    });

    const project = await prisma.project.findFirst({
      where: { id: data.projectId, deletedAt: null },
      select: {
        id: true,
        code: true,
        supplierId: true,
        assignedTeamId: true,
      },
    });
    if (!project) throw new AppError("Project not found.");
    await assertProjectVisibleToUser(user, project);

    const requestedTeamId =
      data.teamId && data.teamId !== "DA_ASSEGNARE" ? data.teamId : null;
    const returnTeamId = requestedTeamId || project.assignedTeamId || null;
    let visitSupplierId = project.supplierId;
    if (returnTeamId) {
      const team = await prisma.team.findFirst({
        where: { id: returnTeamId, deletedAt: null },
        select: { id: true, code: true, supplierId: true },
      });
      if (!team) {
        if (requestedTeamId) throw new AppError("Crew not found.");
      } else {
        await assertTeamVisibleToUser(user, team);
        visitSupplierId = team.supplierId;
      }
    }

    const supplierId =
      (await requireSupplierScope(user, visitSupplierId)) ?? visitSupplierId;

    const canSeeCost = !isInstallerRole(user.role);
    const start = data.plannedStart ? toDay(data.plannedStart) : null;
    const end = start
      ? addDays(start, Math.max(0, Math.ceil(data.durationDays) - 1))
      : null;
    const ip = await getRequestIp();

    await withPlanningCapacityLock(async () =>
    prisma.$transaction(async (tx) => {
      if (returnTeamId && start && end) {
        await assertTeamCapacityFree(tx, {
          teamId: returnTeamId,
          projectId: project.id,
          projectCode: project.code,
          startDate: start,
          endDate: end,
          userId: user.id,
          userLabel: user.fullName,
        });
      }

      let issueId = data.issueId || null;
      const followUpType = data.type === "SNAG" ? "SNAG" : "RITORNO";
      const shouldCreateProblem =
        !issueId &&
        (data.createProblem === "1" ||
          data.createProblem === "true" ||
          data.createProblem === "on");

      if (shouldCreateProblem) {
        const issue = await tx.issue.create({
          data: {
            projectId: project.id,
            teamId: returnTeamId,
            category: data.problemCategory || (data.type === "SNAG" ? "PROBLEMA_TECNICO" : "MATERIALE_MANCANTE"),
            severity: data.priority === "CRITICA" ? "CRITICA" : "MEDIA",
            description: data.reason,
            occurredAt: new Date(),
            responsibility: data.type === "SNAG" ? "AZIENDA" : "AZIENDA",
            impactsPlanning: true,
            planningImpact: followUpType,
            followUpType,
            requiredAction:
              data.type === "SNAG"
                ? "Pianificare snag / ritocco dopo contestazione cliente"
                : "Pianificare ritorno per completare l'installazione",
            createdById: user.id,
          },
        });
        issueId = issue.id;
      } else if (issueId) {
        await tx.issue.updateMany({
          where: { id: issueId, projectId: project.id, deletedAt: null },
          data: {
            followUpType,
            planningImpact: followUpType,
            impactsPlanning: true,
          },
        });
      }

      const row = await tx.returnVisit.create({
        data: {
          projectId: project.id,
          supplierId,
          teamId: returnTeamId,
          issueId: issueId || null,
          type: data.type,
          reason: data.reason,
          description: data.description || null,
          priority: data.priority,
          durationDays: data.durationDays,
          technicians: data.technicians,
          plannedStart: start,
          plannedEnd: end,
          requestedDate: new Date(),
          status: start ? "PIANIFICATO" : "DA_PIANIFICARE",
          internalCost: canSeeCost ? data.internalCost : null,
          createdById: user.id,
          ownerUserId: user.id,
        },
      });

      await tx.project.update({
        where: { id: project.id },
        data: {
          matrixCategory: data.type === "SNAG" ? "SNAG" : "RITORNO",
          version: { increment: 1 },
        },
      });

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "RITORNO_CREATO",
        entity: "ReturnVisit",
        entityId: row.id,
        entityLabel: project.code,
        summary: `${data.type} su ${project.code}: ${data.reason}`,
        ip,
      });

      return row;
    }),
    );

    await notifyCompanySide(prisma, {
      excludeUserId: user.id,
      payload: {
        type: "RITORNO_CREATO",
        title: `${data.type} su ${project.code}`,
        body: data.reason,
        category: "RITORNO",
        priority: data.priority,
        projectId: project.id,
        link: `/planning?progetto=${project.id}`,
      },
    });

    if (supplierId) {
      await notifyRoles(prisma, {
        roles: ["INSTALLATORE"],
        supplierId,
        excludeUserId: user.id,
        payload: {
          type: "RITORNO_CREATO",
          title: `${data.type} su ${project.code}`,
          body: data.reason,
          category: "RITORNO",
          projectId: project.id,
          link: `/planning?progetto=${project.id}`,
        },
      });
    }

    await syncProjectCompletion(project.id, prisma, {
      userId: user.id,
      userLabel: user.fullName,
    });
    revalidateMatrix(project.id);
    return actionOk(
      data.type === "SNAG"
        ? "Snag planned (a visit for a customer defect or non-conformity)."
        : "Return Visit planned (a visit to finish an interrupted installation).",
    );
  } catch (error) {
    return toActionResult(error);
  }
}

export async function saveMatrixPreferenceAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser();
    const key = String(formData.get("key") || "matrix.vista");
    const value = String(formData.get("value") || "");
    await prisma.userPreference.upsert({
      where: { userId_key: { userId: user.id, key } },
      create: { userId: user.id, key, value },
      update: { value },
    });
    revalidatePath("/planning");
    return actionOk("Preference saved.");
  } catch (error) {
    return toActionResult(error);
  }
}

const capacityBlockSchema = z.object({
  teamId: z.string().min(1),
  startDate: z.string().min(1),
  durationDays: z.coerce.number().min(1).max(60).default(1),
  category: z.enum(CAPACITY_BLOCK_CATEGORY_CODES),
  reason: z.string().max(150).optional(),
});

/**
 * Blocco capacità non-commessa dalla cella vuota della matrice (Note #010).
 */
export async function createCapacityBlockAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("pianificazione.modifica");
    denyInstallerOperationalWrite(user);
    const data = capacityBlockSchema.parse({
      teamId: formData.get("teamId"),
      startDate: formData.get("startDate"),
      durationDays: formData.get("durationDays"),
      category: formData.get("category"),
      reason: formData.get("reason") || undefined,
    });
    if (capacityBlockRequiresText(data.category) && !data.reason?.trim()) {
      throw new AppError("Enter a short reason for Other.", {
        fieldErrors: { reason: "A reason is required." },
      });
    }

    const team = await prisma.team.findFirst({
      where: { id: data.teamId, deletedAt: null },
    });
    if (!team) throw new AppError("Crew not found.");
    await assertTeamVisibleToUser(user, team);

    const start = toDay(data.startDate);
    const end = addDays(start, Math.max(0, Math.ceil(data.durationDays) - 1));
    const label = capacityBlockLabel(data.category);
    const reason = data.reason?.trim() || label;

    await withPlanningCapacityLock(async () => {
      await prisma.$transaction(async (tx) => {
        await assertTeamCapacityFree(tx, {
          teamId: team.id,
          projectId: `__new_avail__${user.id}`,
          projectCode: label,
          startDate: start,
          endDate: end,
          userId: user.id,
          userLabel: user.fullName,
        });
        const created = await tx.teamAvailability.create({
          data: {
            teamId: team.id,
            startDate: start,
            endDate: end,
            status: "NON_DISPONIBILE",
            technicians: 0,
            category: data.category,
            reason,
            weekKey: weekKey(start),
            createdById: user.id,
          },
        });
        await recordAudit(tx, {
          userId: user.id,
          userLabel: user.fullName,
          action: "AGGIORNAMENTO_DISPONIBILITA",
          entity: "TeamAvailability",
          entityId: created.id,
          entityLabel: `${team.code} ${label}`,
          summary: `Blocco capacità ${label} ${team.code} ${data.startDate} (${data.durationDays}g)`,
          ip: await getRequestIp(),
        });
      });
    });

    revalidateMatrix();
    revalidatePath("/disponibilita");
    return actionOk(`${label} recorded: capacity is occupied on the matrix.`);
  } catch (error) {
    return toActionResult(error);
  }
}

const cancelReturnSchema = z.object({
  returnVisitId: z.string().min(1),
  confirm: z.string().optional(),
});

export async function cancelReturnVisitAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("ritorni.gestisci");
    denyInstallerOperationalWrite(user);
    const data = cancelReturnSchema.parse({
      returnVisitId: formData.get("returnVisitId"),
      confirm: formData.get("confirm"),
    });
    if (data.confirm !== "1" && data.confirm !== "true" && data.confirm !== "on") {
      throw new AppError("Confirm the cancellation.");
    }

    const row = await prisma.returnVisit.findFirst({
      where: { id: data.returnVisitId, deletedAt: null },
      include: {
        project: {
          select: {
            id: true,
            code: true,
            supplierId: true,
          },
        },
        team: { select: { id: true, code: true, supplierId: true } },
      },
    });
    if (!row) throw new AppError("Return Visit or Snag not found.");
    await assertProjectVisibleToUser(user, row.project);
    if (row.team) await assertTeamVisibleToUser(user, row.team);

    const gate = canCancelPlannedReturn({ status: row.status, deletedAt: row.deletedAt });
    if (!gate.ok) throw new AppError(gate.reason);

    const ip = await getRequestIp();
    await withPlanningCapacityLock(async () => {
      await prisma.$transaction(async (tx) => {
        await tx.returnVisit.update({
          where: { id: row.id },
          data: { status: "ANNULLATO" },
        });

        if (row.issueId) {
          const issue = await tx.issue.findFirst({
            where: { id: row.issueId, deletedAt: null },
          });
          if (
            issue &&
            shouldAnnulLinkedIssue({
              issueStatus: issue.status,
              followUpType: issue.followUpType,
              returnType: row.type,
            })
          ) {
            await tx.issue.update({
              where: { id: issue.id },
              data: {
                status: "ANNULLATO",
                impactsPlanning: false,
                planningImpact: "NONE",
                followUpType: null,
                resolutionNote: "Annullato: inserimento errato nel Planning.",
                resolvedAt: new Date(),
                resolvedById: user.id,
              },
            });
          } else if (issue) {
            await tx.issue.update({
              where: { id: issue.id },
              data: {
                impactsPlanning: false,
                planningImpact: "NONE",
                followUpType: null,
              },
            });
          }
        }

        const remaining = await tx.returnVisit.count({
          where: {
            projectId: row.projectId,
            deletedAt: null,
            status: { in: ["DA_PIANIFICARE", "PIANIFICATO", "IN_CORSO"] },
            id: { not: row.id },
          },
        });
        if (remaining === 0) {
          await tx.project.update({
            where: { id: row.projectId },
            data: { matrixCategory: null, version: { increment: 1 } },
          });
        } else {
          await tx.project.update({
            where: { id: row.projectId },
            data: { version: { increment: 1 } },
          });
        }

        await recordAudit(tx, {
          userId: user.id,
          userLabel: user.fullName,
          action: "RITORNO_ANNULLATO",
          entity: "ReturnVisit",
          entityId: row.id,
          entityLabel: row.project.code,
          summary: `Annullato ${row.type} su ${row.project.code} (inserimento errato). Capacità liberata.`,
          ip,
        });

        await syncProjectCompletion(row.projectId, tx, {
          userId: user.id,
          userLabel: user.fullName,
        });
      });
    });

    await notifyCompanySide(prisma, {
      excludeUserId: user.id,
      payload: {
        type: "RITORNO_CREATO",
        title: `${row.type} annullato su ${row.project.code}`,
        body: "Rimosso dal Planning: inserimento errato. Capacità squadra liberata.",
        category: "RITORNO",
        projectId: row.project.id,
        link: `/planning?progetto=${row.project.id}`,
      },
    });

    await syncProjectCompletion(row.projectId, prisma, {
      userId: user.id,
      userLabel: user.fullName,
    });
    revalidateMatrix(row.projectId);
    return actionOk(
      row.type === "SNAG"
        ? "Snag cancelled and removed from Planning. Capacity released."
        : "Return Visit cancelled and removed from Planning. Capacity released.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}

const removeCapacityBlockSchema = z.object({
  availabilityId: z.string().min(1),
  confirm: z.string().optional(),
});

export async function removeCapacityBlockAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("pianificazione.modifica");
    denyInstallerOperationalWrite(user);
    const data = removeCapacityBlockSchema.parse({
      availabilityId: formData.get("availabilityId"),
      confirm: formData.get("confirm"),
    });
    if (data.confirm !== "1" && data.confirm !== "true" && data.confirm !== "on") {
      throw new AppError("Confirm removal of the block.");
    }

    const row = await prisma.teamAvailability.findFirst({
      where: { id: data.availabilityId, deletedAt: null },
      include: { team: true },
    });
    if (!row) throw new AppError("Block not found.");
    await assertTeamVisibleToUser(user, row.team);

    const gate = canRemoveCapacityBlock({ status: row.status, deletedAt: row.deletedAt });
    if (!gate.ok) throw new AppError(gate.reason);

    const ip = await getRequestIp();
    const displayLabel = capacityBlockLabel(row.category) || row.reason || "Unavailable";
    const storedLabel = capacityBlockLabel(row.category) || row.reason || "Indisponibile";
    await prisma.teamAvailability.update({
      where: { id: row.id },
      data: { deletedAt: new Date(), status: "DISPONIBILE" },
    });
    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: "RIMOZIONE_BLOCCO_CAPACITA",
      entity: "TeamAvailability",
      entityId: row.id,
      entityLabel: `${row.team.code} ${storedLabel}`,
      summary: `Rimosso blocco capacità ${storedLabel} su ${row.team.code}. Capacità ripristinata.`,
      ip,
    });

    revalidateMatrix();
    revalidatePath("/disponibilita");
    return actionOk(`Block ${displayLabel} removed. The crew's capacity is restored.`);
  } catch (error) {
    return toActionResult(error);
  }
}
