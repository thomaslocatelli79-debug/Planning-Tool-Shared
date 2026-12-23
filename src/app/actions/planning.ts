"use server";

/**
 * Server action del workflow di pianificazione:
 * proposta, controproposta, assegnazione squadra, conferma, Green Light,
 * spostamenti dal calendario, avanzamento e chiusura attivita'.
 *
 * Nessuna modifica cancella il valore precedente: ogni passaggio genera una
 * revisione numerata e conserva lo storico delle proposte.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireActionUser, denyInstallerOperationalWrite, type CurrentUser } from "@/lib/auth/guard";
import { asPlanningStatus, asProjectStatus } from "@/lib/domain/coerce";
import type { Check } from "@/lib/domain/conflicts";
import { isInstallerRole } from "@/lib/domain/enums";
import {
  bypassableForcePlanningWarnings,
  decideForcePlanning,
  physicalCapacityChecks,
} from "@/lib/domain/force-planning";
import { resolveCompanyApplyPlanOutcome } from "@/lib/domain/operational-labels";
import {
  OPEN_PREPLANNING_STATUSES,
  statusAfterLastAllocationRemoved,
} from "@/lib/domain/planning-allocation";
import { evaluateOverride } from "@/lib/domain/override";
import { can } from "@/lib/domain/permissions";
import { revisionLabel } from "@/lib/domain/workflow";
import { formatDay, formatRange, inclusiveDays } from "@/lib/utils/dates";
import {
  actionOk,
  AppError,
  assertVersion,
  NotFoundError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { recordAudit } from "@/lib/services/audit";
import {
  canAuthorizeAssignmentOverlap,
  findTeamCapacityConflict,
  PlanningCapacityConflictError,
  withPlanningCapacityLock,
} from "@/lib/services/capacity-guard";
import { notifyCompanySide, notifyRoles } from "@/lib/services/notifications";
import { loadProjectForUser, refreshProjectPages } from "@/lib/services/project-access";
import { settings } from "@/lib/services/settings";
import { syncProjectCompletion } from "@/lib/services/project-completion";
import {
  parseInstalledQuantityForm,
  recordInstallationQuantitiesInTx,
} from "@/lib/services/installation-quantity";
import { installationDiscrepancies } from "@/lib/domain/installation-discrepancy";
import {
  evaluateProjectDetail,
  loadProjectDetail,
  runChecksForCandidate,
} from "@/lib/services/project-context";
import {
  activityUpdateSchema,
  assignmentSchema,
  completionSchema,
  counterEvaluationSchema,
  counterProposalSchema,
  formToObject,
  forcePlanningSchema,
  moveAssignmentSchema,
  proposalResponseSchema,
  proposalSchema,
} from "@/lib/validation/schemas";

type Tx = Prisma.TransactionClient;

/** Applica la regola di override e traduce il rifiuto in errore utente. */
function assertBlocksResolved(
  checks: Check[],
  user: CurrentUser,
  overrideReason: string | null | undefined,
): { overridden: boolean } {
  const decision = evaluateOverride({ checks, role: user.role, reason: overrideReason });

  if (decision.outcome === "NEGATO_PERMESSO") {
    throw new AppError(decision.message, { code: "BLOCCHI_PRESENTI" });
  }
  if (decision.outcome === "MOTIVAZIONE_MANCANTE") {
    throw new AppError(decision.message, { code: "OVERRIDE_MOTIVAZIONE" });
  }
  return { overridden: decision.overridden };
}

async function nextRevisionNumber(tx: Tx, projectId: string, kind: string): Promise<number> {
  const count = await tx.planningProposal.count({ where: { projectId, kind } });
  return count + 1;
}

type ApplyPlanParams = {
  tx: Tx;
  user: CurrentUser;
  projectId: string;
  projectCode: string;
  teamId: string;
  startDate: Date;
  endDate: Date;
  technicians: number;
  durationDays: number;
  sourceProposalId?: string | null;
  confirmedByCompany: boolean;
  confirmedBySupplier: boolean;
  label: string;
  changeType: string;
  motivation?: string | null;
  /** Solo override Admin/Operations esplicito. */
  skipCapacityAssert?: boolean;
  /** Snapshot precedente (CAMBIA PLANNING). */
  previous?: {
    startDate: Date;
    endDate: Date;
    durationDays: number;
    teamId: string;
    teamLabel: string | null;
  };
  reasonCode?: string | null;
  note?: string | null;
  linkedIssueId?: string | null;
  /** REPLACE (default MOVE) | ADD_RESOURCE */
  allocationMode?: "REPLACE" | "ADD_RESOURCE";
  /** Assegnazione ATTIVA da sostituire (MOVE). Se assente, REPLACE supera tutte. */
  replaceAssignmentId?: string | null;
  /** Non promuovere preplanning a Confermato/Green Light. */
  preserveLifecycle?: boolean;
  /** Planner ha scelto UNISCI sullo stesso giorno/squadra. */
  allowSameDayMerge?: boolean;
  allocationKind?: "PRIMARY" | "ADDITIONAL";
};

/**
 * Rende attiva una pianificazione: supera l'assegnazione precedente (MOVE),
 * aggiunge una risorsa (ADD_RESOURCE), aggiorna la commessa e registra la revisione.
 * Esportata per CAMBIA PLANNING (stesso percorso capacita').
 */
export async function applyPlan(params: ApplyPlanParams) {
  const {
    tx,
    user,
    projectId,
    projectCode,
    teamId,
    startDate,
    endDate,
    technicians,
    durationDays,
    confirmedByCompany,
    confirmedBySupplier,
    label,
    changeType,
    motivation,
    skipCapacityAssert,
  } = params;

  const allocationMode = params.allocationMode ?? "REPLACE";
  const allocationKind =
    params.allocationKind ??
    (allocationMode === "ADD_RESOURCE" ? "ADDITIONAL" : "PRIMARY");

  let overlapGroupId: string | null = null;

  // Re-check atomico sullo stato DB corrente (dentro la transaction).
  if (!skipCapacityAssert) {
    const conflict = await findTeamCapacityConflict(tx, {
      teamId,
      projectId,
      startDate,
      endDate,
    });
    if (conflict) {
      if (
        params.allowSameDayMerge &&
        canAuthorizeAssignmentOverlap(conflict.kind)
      ) {
        overlapGroupId = crypto.randomUUID();
        await tx.planningAssignment.updateMany({
          where: {
            projectId: conflict.conflictingProjectId,
            teamId,
            status: "ATTIVA",
            deletedAt: null,
            startDate: { lte: endDate },
            endDate: { gte: startDate },
          },
          data: {
            authorizedOverlap: true,
            overlapGroupId,
            overlapAuthorizedAt: new Date(),
            overlapAuthorizedById: user.id,
          },
        });
      } else {
        throw new PlanningCapacityConflictError(conflict);
      }
    }
  }

  if (allocationMode === "REPLACE") {
    if (params.replaceAssignmentId) {
      await tx.planningAssignment.updateMany({
        where: {
          id: params.replaceAssignmentId,
          projectId,
          status: "ATTIVA",
        },
        data: { status: "SUPERATA", supersededAt: new Date() },
      });
    } else {
      await tx.planningAssignment.updateMany({
        where: { projectId, status: "ATTIVA" },
        data: { status: "SUPERATA", supersededAt: new Date() },
      });
    }

    if (params.preserveLifecycle) {
      await tx.preplanning.updateMany({
        where: {
          projectId,
          deletedAt: null,
          status: { in: [...OPEN_PREPLANNING_STATUSES] },
        },
        data: {
          teamId,
          startDate,
          endDate,
          durationDays,
          technicians,
        },
      });
    } else {
      await tx.preplanning.updateMany({
        where: {
          projectId,
          deletedAt: null,
          status: { in: [...OPEN_PREPLANNING_STATUSES] },
        },
        data: { status: "ANNULLATO" },
      });
    }
  }

  const assignment = await tx.planningAssignment.create({
    data: {
      projectId,
      teamId,
      startDate,
      endDate,
      technicians,
      durationDays,
      status: "ATTIVA",
      confirmedByCompany,
      confirmedBySupplier,
      sourceProposalId: params.sourceProposalId ?? null,
      note: motivation ?? null,
      createdById: user.id,
      allocationKind,
      authorizedOverlap: Boolean(overlapGroupId),
      overlapGroupId,
      overlapAuthorizedAt: overlapGroupId ? new Date() : null,
      overlapAuthorizedById: overlapGroupId ? user.id : null,
      replacedAssignmentId: params.replaceAssignmentId ?? null,
    },
  });

  const project = await tx.project.findUniqueOrThrow({ where: { id: projectId } });
  const outcome = resolveCompanyApplyPlanOutcome({
    confirmedByCompany,
    currentStatus: asProjectStatus(project.status),
    greenLight: project.greenLight,
    isPreplanning: project.isPreplanning,
    currentPlanningStatus: project.planningStatus,
    preserveLifecycle: params.preserveLifecycle,
  });

  if (allocationMode === "ADD_RESOURCE") {
    await tx.project.update({
      where: { id: projectId },
      data: {
        revisionCount: { increment: 1 },
        version: { increment: 1 },
      },
    });
  } else {
    await tx.project.update({
      where: { id: projectId },
      data: {
        assignedTeamId: teamId,
        plannedStart: startDate,
        plannedEnd: endDate,
        technicians,
        durationDays,
        planningStatus: outcome.planningStatus,
        status: outcome.status,
        isPreplanning: params.preserveLifecycle
          ? project.isPreplanning
          : project.isPreplanning && outcome.planningStatus === "PREPIANIFICATA",
        confirmedAt: outcome.setConfirmedAt
          ? (project.confirmedAt ?? new Date())
          : project.confirmedAt,
        revisionCount: { increment: 1 },
        version: { increment: 1 },
      },
    });
  }

  const team = await tx.team.findUnique({ where: { id: teamId } });

  await tx.planningRevision.create({
    data: {
      projectId,
      revisionNumber: project.revisionCount + 1,
      label,
      changeType,
      authorLabel: user.fullName,
      teamId,
      teamLabel: team ? `${team.code} - ${team.name}` : null,
      startDate,
      endDate,
      technicians,
      durationDays,
      motivation: motivation ?? null,
      previousStartDate: params.previous?.startDate ?? null,
      previousEndDate: params.previous?.endDate ?? null,
      previousDurationDays: params.previous?.durationDays ?? null,
      previousTeamId: params.previous?.teamId ?? null,
      previousTeamLabel: params.previous?.teamLabel ?? null,
      reasonCode: params.reasonCode ?? null,
      note: params.note ?? null,
      linkedIssueId: params.linkedIssueId ?? null,
      createdById: user.id,
    },
  });

  await recordAudit(tx, {
    userId: user.id,
    userLabel: user.fullName,
    action: changeType,
    entity: "PlanningAssignment",
    entityId: assignment.id,
    entityLabel: projectCode,
    summary: `${label}: ${team?.code ?? "squadra"} dal ${formatDay(startDate)} al ${formatDay(endDate)} (${technicians} tecnici, ${durationDays} giorni)`,
    details: {
      motivazione: motivation ?? null,
      reasonCode: params.reasonCode ?? null,
      note: params.note ?? null,
      allocationMode,
      allocationKind,
      allowSameDayMerge: params.allowSameDayMerge ?? false,
      overlapGroupId,
      preserveLifecycle: params.preserveLifecycle ?? false,
      replacedAssignmentId: params.replaceAssignmentId ?? null,
      previous: params.previous
        ? {
            startDate: params.previous.startDate.toISOString(),
            endDate: params.previous.endDate.toISOString(),
            durationDays: params.previous.durationDays,
            teamId: params.previous.teamId,
            teamLabel: params.previous.teamLabel,
          }
        : null,
      linkedIssueId: params.linkedIssueId ?? null,
    },
  });

  await syncProjectCompletion(projectId, tx, {
    userId: user.id,
    userLabel: user.fullName,
  });

  return assignment;
}

type ReleasePlanParams = {
  tx: Tx;
  user: CurrentUser;
  projectId: string;
  projectCode: string;
  assignmentId?: string | null;
  reasonCode: string;
  note?: string | null;
};

/** Rimuove l'allocazione attiva senza cancellare la commessa. */
export async function releasePlan(params: ReleasePlanParams) {
  const { tx, user, projectId, projectCode, reasonCode } = params;
  const now = new Date();

  if (params.assignmentId) {
    await tx.planningAssignment.updateMany({
      where: {
        id: params.assignmentId,
        projectId,
        status: "ATTIVA",
        deletedAt: null,
      },
      data: { status: "ANNULLATA", supersededAt: now },
    });
  } else {
    await tx.planningAssignment.updateMany({
      where: { projectId, status: "ATTIVA", deletedAt: null },
      data: { status: "ANNULLATA", supersededAt: now },
    });
  }

  await tx.preplanning.updateMany({
    where: {
      projectId,
      deletedAt: null,
      status: { in: [...OPEN_PREPLANNING_STATUSES] },
    },
    data: { status: "ANNULLATO" },
  });

  const remaining = await tx.planningAssignment.findMany({
    where: { projectId, status: "ATTIVA", deletedAt: null },
    orderBy: { createdAt: "asc" },
  });

  const project = await tx.project.findUniqueOrThrow({
    where: { id: projectId },
  });

  if (remaining.length === 0) {
    await tx.project.update({
      where: { id: projectId },
      data: {
        assignedTeamId: null,
        plannedStart: null,
        plannedEnd: null,
        technicians: null,
        durationDays: null,
        planningStatus: "NON_PIANIFICATA",
        isPreplanning: false,
        matrixCategory: null,
        greenLight: false,
        greenLightForced: false,
        greenLightAt: null,
        greenLightById: null,
        status: statusAfterLastAllocationRemoved(project.status),
        version: { increment: 1 },
        revisionCount: { increment: 1 },
      },
    });
  } else {
    const primary =
      remaining.find((row) => row.allocationKind !== "ADDITIONAL") ??
      remaining[0]!;
    await tx.project.update({
      where: { id: projectId },
      data: {
        assignedTeamId: primary.teamId,
        plannedStart: primary.startDate,
        plannedEnd: primary.endDate,
        technicians: primary.technicians,
        durationDays: primary.durationDays,
        version: { increment: 1 },
        revisionCount: { increment: 1 },
      },
    });
  }

  const team = remaining[0]
    ? await tx.team.findUnique({ where: { id: remaining[0].teamId } })
    : null;

  await tx.planningRevision.create({
    data: {
      projectId,
      revisionNumber: project.revisionCount + 1,
      label: "Rimozione dal planning",
      changeType: "PLANNING_REMOVED",
      authorLabel: user.fullName,
      teamId: remaining[0]?.teamId ?? null,
      teamLabel: team ? `${team.code} - ${team.name}` : null,
      motivation: params.note?.trim() || reasonCode,
      reasonCode,
      note: params.note?.trim() || null,
      previousStartDate: project.plannedStart,
      previousEndDate: project.plannedEnd,
      previousDurationDays: project.durationDays,
      previousTeamId: project.assignedTeamId,
      createdById: user.id,
    },
  });

  await recordAudit(tx, {
    userId: user.id,
    userLabel: user.fullName,
    action: "PLANNING_REMOVED",
    entity: "Project",
    entityId: projectId,
    entityLabel: projectCode,
    summary: `Rimossa pianificazione attiva di ${projectCode} (${reasonCode})`,
    details: {
      reasonCode,
      note: params.note ?? null,
      assignmentId: params.assignmentId ?? null,
      remainingActive: remaining.length,
    },
  });

  await syncProjectCompletion(projectId, tx, {
    userId: user.id,
    userLabel: user.fullName,
  });
}

// -----------------------------------------------------------------------------
// 1. Proposta dell'Azienda
// -----------------------------------------------------------------------------

export async function sendProposalAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("proposta.invia");
    const data = proposalSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);

    if (!project.supplierId) {
      throw new AppError(
        "Assign an installer supplier to the project before sending the proposal.",
      );
    }

    const durationDays =
      data.durationDays ?? inclusiveDays(data.startDate, data.endDate);

    await prisma.$transaction(async (tx) => {
      await tx.planningProposal.updateMany({
        where: { projectId: project.id, status: "IN_ATTESA" },
        data: { status: "SUPERATA", supersededAt: new Date() },
      });

      const revisionNumber = await nextRevisionNumber(tx, project.id, "PROPOSTA");

      const proposal = await tx.planningProposal.create({
        data: {
          projectId: project.id,
          revisionNumber,
          kind: "PROPOSTA",
          status: "IN_ATTESA",
          teamId: data.teamId ?? null,
          startDate: data.startDate,
          endDate: data.endDate,
          technicians: data.technicians ?? null,
          durationDays,
          note: data.note ?? null,
          createdById: user.id,
        },
      });

      await tx.project.update({
        where: { id: project.id },
        data: {
          planningStatus: "IN_PROPOSTA",
          status: "PROPOSTA",
          firstProposalAt: project.firstProposalAt ?? new Date(),
          revisionCount: { increment: 1 },
          version: { increment: 1 },
        },
      });

      await tx.planningRevision.create({
        data: {
          projectId: project.id,
          revisionNumber: project.revisionCount + 1,
          label: revisionLabel("PROPOSTA", revisionNumber),
          changeType: "PROPOSTA",
          authorLabel: user.fullName,
          teamId: data.teamId ?? null,
          startDate: data.startDate,
          endDate: data.endDate,
          technicians: data.technicians ?? null,
          durationDays,
          motivation: data.note ?? null,
          createdById: user.id,
        },
      });

      await notifyRoles(tx, {
        roles: ["INSTALLATORE"],
        supplierId: project.supplierId,
        payload: {
          type: "NUOVA_PROPOSTA",
          title: `Nuova proposta per ${project.code}`,
          body: `${project.customerName} - ${project.city}: periodo proposto ${formatRange(data.startDate, data.endDate)}.`,
          projectId: project.id,
          link: `/commesse/${project.id}?sezione=pianificazione`,
        },
      });

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "INVIO_PROPOSTA",
        entity: "PlanningProposal",
        entityId: proposal.id,
        entityLabel: project.code,
        summary: `Proposta ${revisionNumber} inviata: ${formatRange(data.startDate, data.endDate)}`,
      });
    });

    refreshProjectPages(project.id);
    return actionOk("Proposal sent to the Installer.");
  } catch (error) {
    return toActionResult(error);
  }
}

// -----------------------------------------------------------------------------
// 2. Risposta dell'Installatore
// -----------------------------------------------------------------------------

export async function respondProposalAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("proposta.rispondi");
    const data = proposalResponseSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);

    const proposal = await prisma.planningProposal.findFirst({
      where: { id: data.proposalId, projectId: project.id, deletedAt: null },
    });
    if (!proposal) throw new NotFoundError("The proposal no longer exists.");
    if (proposal.status !== "IN_ATTESA") {
      throw new AppError("This proposal has already been handled.");
    }

    if (data.decision === "ACCETTA") {
      if (isInstallerRole(user.role)) {
        throw new AppError(
          "Installer confirmation is no longer required. Use Propose a change on the Operational Sheet if the dates do not work.",
        );
      }
      const teamId = data.teamId ?? proposal.teamId;
      if (!teamId) {
        throw new AppError("Select the crew that will carry out the work.", {
          fieldErrors: { teamId: "Crew is required." },
        });
      }

      const technicians = data.technicians ?? proposal.technicians ?? 2;
      const durationDays =
        data.durationDays ??
        proposal.durationDays ??
        inclusiveDays(proposal.startDate, proposal.endDate);

      const detail = await loadProjectDetail(project.id);
      const checks = await runChecksForCandidate({
        project: detail,
        candidate: {
          teamId,
          startDate: proposal.startDate,
          endDate: proposal.endDate,
          technicians,
          durationDays,
        },
      });

      const blocking = checks.filter((check) => check.severity === "BLOCCO");
      // I blocchi legati alla readiness non impediscono all'Installatore di
      // accettare il periodo: bloccano solo la Green Light finale.
      const planningBlocks = blocking.filter((check) =>
        [
          "DOPPIA_ASSEGNAZIONE",
          "SOVRAPPOSIZIONE_PARZIALE",
          "SQUADRA_NON_DISPONIBILE",
          "SQUADRA_DISATTIVATA",
          "PERIODO_NON_VALIDO",
          "DATA_PRIMA_DI_PRIMA_DATA_UTILE",
          "DATA_OLTRE_ULTIMA_DATA",
        ].includes(check.code),
      );
      if (planningBlocks.length > 0) {
        throw new AppError(
          `Cannot accept: ${planningBlocks.map((c) => c.title).join("; ")}. Send a counterproposal.`,
          { code: "BLOCCHI_PRESENTI" },
        );
      }

      await withPlanningCapacityLock(async () => {
      await prisma.$transaction(async (tx) => {
        await tx.planningProposal.update({
          where: { id: proposal.id },
          data: {
            status: "ACCETTATA",
            respondedById: user.id,
            respondedAt: new Date(),
            responseNote: data.note ?? null,
            teamId,
            technicians,
            durationDays,
          },
        });

        await applyPlan({
          tx,
          user,
          projectId: project.id,
          projectCode: project.code,
          teamId,
          startDate: proposal.startDate,
          endDate: proposal.endDate,
          technicians,
          durationDays,
          sourceProposalId: proposal.id,
          confirmedByCompany: true,
          confirmedBySupplier: true,
          label: "Conferma finale",
          changeType: "CONFERMA_PIANIFICAZIONE",
          motivation: data.note ?? null,
        });

        await tx.project.update({
          where: { id: project.id },
          data: { installerNotConfirmedFlag: false },
        });

        await notifyCompanySide(tx, {
          plannerId: project.plannerId,
          excludeUserId: user.id,
          payload: {
            type: "PROPOSTA_ACCETTATA",
            title: `Proposta accettata su ${project.code}`,
            body: `${user.fullName} ha accettato il periodo ${formatRange(proposal.startDate, proposal.endDate)}.`,
            projectId: project.id,
            link: `/planning?progetto=${project.id}`,
          },
        });
      });
      });

      refreshProjectPages(project.id);
      return actionOk("Proposal accepted and planning confirmed.");
    }

    if (data.decision === "RICHIEDI_INFORMAZIONI") {
      if (!data.note || data.note.trim().length < 5) {
        throw new AppError("Write which information is needed.", {
          fieldErrors: { note: "Say what is missing." },
        });
      }
      await prisma.$transaction(async (tx) => {
        await tx.planningRevision.create({
          data: {
            projectId: project.id,
            revisionNumber: project.revisionCount + 1,
            label: "Richiesta informazioni",
            changeType: "RICHIESTA_INFORMAZIONI",
            authorLabel: user.fullName,
            motivation: data.note ?? null,
            createdById: user.id,
          },
        });
        await tx.project.update({
          where: { id: project.id },
          data: { revisionCount: { increment: 1 } },
        });
        await tx.comment.create({
          data: {
            projectId: project.id,
            body: `Richiesta informazioni dall'Installatore: ${data.note}`,
            createdById: user.id,
          },
        });
        await notifyCompanySide(tx, {
          plannerId: project.plannerId,
          excludeUserId: user.id,
          payload: {
            type: "NUOVA_CONTROPROPOSTA",
            title: `Richiesta informazioni su ${project.code}`,
            body: data.note ?? null,
            projectId: project.id,
            link: `/commesse/${project.id}?sezione=pianificazione`,
          },
        });
        await recordAudit(tx, {
          userId: user.id,
          userLabel: user.fullName,
          action: "RICHIESTA_INFORMAZIONI",
          entity: "PlanningProposal",
          entityId: proposal.id,
          entityLabel: project.code,
          summary: "L'Installatore ha chiesto informazioni aggiuntive",
        });
      });

      refreshProjectPages(project.id);
      return actionOk("Request sent to the company.");
    }

    // RIFIUTA o INDISPONIBILE
    const isUnavailable = data.decision === "INDISPONIBILE";
    if (!data.note || data.note.trim().length < 5) {
      throw new AppError("State the reason for the rejection or the unavailability.", {
        fieldErrors: { note: "A reason is required." },
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.planningProposal.update({
        where: { id: proposal.id },
        data: {
          status: "RIFIUTATA",
          respondedById: user.id,
          respondedAt: new Date(),
          responseNote: data.note ?? null,
        },
      });
      await tx.project.update({
        where: { id: project.id },
        data: {
          planningStatus: "NON_PIANIFICATA",
          status: "PRONTA_PER_PROPOSTA",
          revisionCount: { increment: 1 },
          version: { increment: 1 },
        },
      });
      await tx.planningRevision.create({
        data: {
          projectId: project.id,
          revisionNumber: project.revisionCount + 1,
          label: isUnavailable ? "Indisponibilita' dichiarata" : "Proposta rifiutata",
          changeType: isUnavailable ? "INDISPONIBILITA" : "RIFIUTO_PROPOSTA",
          authorLabel: user.fullName,
          startDate: proposal.startDate,
          endDate: proposal.endDate,
          motivation: data.note ?? null,
          createdById: user.id,
        },
      });
      await notifyCompanySide(tx, {
        plannerId: project.plannerId,
        excludeUserId: user.id,
        payload: {
          type: "PROPOSTA_RIFIUTATA",
          title: `${isUnavailable ? "Indisponibilita'" : "Proposta rifiutata"} su ${project.code}`,
          body: data.note ?? null,
          severity: "AVVISO",
          projectId: project.id,
          link: `/commesse/${project.id}?sezione=pianificazione`,
        },
      });
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: isUnavailable ? "INDISPONIBILITA" : "RIFIUTO_PROPOSTA",
        entity: "PlanningProposal",
        entityId: proposal.id,
        entityLabel: project.code,
        summary: data.note ?? "",
      });
    });

    refreshProjectPages(project.id);
    return actionOk(
      isUnavailable ? "Unavailability recorded." : "Proposal rejected.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}

// -----------------------------------------------------------------------------
// 3. Controproposta dell'Installatore
// -----------------------------------------------------------------------------

export async function sendCounterProposalAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("proposta.rispondi");
    if (isInstallerRole(user.role)) {
      throw new AppError(
        "Use Propose a change on the Operational Sheet (proposed date and reason). The plan does not change until the Planner decides.",
      );
    }
    const data = counterProposalSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);

    const original = await prisma.planningProposal.findFirst({
      where: { id: data.proposalId, projectId: project.id, deletedAt: null },
    });
    if (!original) throw new NotFoundError("The original proposal no longer exists.");

    await prisma.$transaction(async (tx) => {
      await tx.planningProposal.update({
        where: { id: original.id },
        data: {
          status: "SUPERATA",
          respondedById: user.id,
          respondedAt: new Date(),
          responseNote: data.motivation,
          supersededAt: new Date(),
        },
      });

      const revisionNumber = await nextRevisionNumber(tx, project.id, "CONTROPROPOSTA");

      const counter = await tx.planningProposal.create({
        data: {
          projectId: project.id,
          revisionNumber,
          kind: "CONTROPROPOSTA",
          status: "IN_ATTESA",
          teamId: data.teamId,
          startDate: data.startDate,
          endDate: data.endDate,
          technicians: data.technicians,
          durationDays: data.durationDays,
          motivation: data.motivation,
          createdById: user.id,
        },
      });

      await tx.project.update({
        where: { id: project.id },
        data: {
          planningStatus: "IN_CONTROPROPOSTA",
          status: "CONTROPROPOSTA",
          revisionCount: { increment: 1 },
          version: { increment: 1 },
        },
      });

      const team = await tx.team.findUnique({ where: { id: data.teamId } });

      await tx.planningRevision.create({
        data: {
          projectId: project.id,
          revisionNumber: project.revisionCount + 1,
          label: revisionLabel("CONTROPROPOSTA", revisionNumber),
          changeType: "CONTROPROPOSTA",
          authorLabel: user.fullName,
          teamId: data.teamId,
          teamLabel: team ? `${team.code} - ${team.name}` : null,
          startDate: data.startDate,
          endDate: data.endDate,
          technicians: data.technicians,
          durationDays: data.durationDays,
          motivation: data.motivation,
          createdById: user.id,
        },
      });

      await notifyCompanySide(tx, {
        plannerId: project.plannerId,
        excludeUserId: user.id,
        payload: {
          type: "NUOVA_CONTROPROPOSTA",
          title: `Controproposta su ${project.code}`,
          body: `Nuovo periodo proposto: ${formatRange(data.startDate, data.endDate)} con ${team?.code ?? "squadra"}.`,
          severity: "AVVISO",
          projectId: project.id,
          link: `/commesse/${project.id}?sezione=pianificazione`,
        },
      });

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "CONTROPROPOSTA",
        entity: "PlanningProposal",
        entityId: counter.id,
        entityLabel: project.code,
        summary: `Controproposta ${revisionNumber}: ${formatRange(data.startDate, data.endDate)}`,
        details: { motivazione: data.motivation },
      });
    });

    refreshProjectPages(project.id);
    return actionOk("Counterproposal sent to the company.");
  } catch (error) {
    return toActionResult(error);
  }
}

// -----------------------------------------------------------------------------
// 4. Valutazione della controproposta da parte dell'Azienda
// -----------------------------------------------------------------------------

export async function evaluateCounterProposalAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("proposta.valuta");
    const data = counterEvaluationSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);

    const counter = await prisma.planningProposal.findFirst({
      where: {
        id: data.proposalId,
        projectId: project.id,
        kind: "CONTROPROPOSTA",
        deletedAt: null,
      },
    });
    if (!counter) throw new NotFoundError("The counterproposal no longer exists.");
    if (counter.status !== "IN_ATTESA") {
      throw new AppError("This counterproposal has already been reviewed.");
    }
    if (!counter.teamId) throw new AppError("The counterproposal does not name a crew.");

    if (data.decision === "ACCETTA") {
      await withPlanningCapacityLock(async () => {
        await prisma.$transaction(async (tx) => {
          await tx.planningProposal.update({
            where: { id: counter.id },
            data: {
              status: "ACCETTATA",
              respondedById: user.id,
              respondedAt: new Date(),
              responseNote: data.note ?? null,
            },
          });

          await applyPlan({
            tx,
            user,
            projectId: project.id,
            projectCode: project.code,
            teamId: counter.teamId!,
            startDate: counter.startDate,
            endDate: counter.endDate,
            technicians: counter.technicians ?? 2,
            durationDays:
              counter.durationDays ??
              inclusiveDays(counter.startDate, counter.endDate),
            sourceProposalId: counter.id,
            confirmedByCompany: true,
            confirmedBySupplier: true,
            label: "Conferma finale",
            changeType: "CONFERMA_PIANIFICAZIONE",
            motivation: data.note ?? null,
          });

          await notifyRoles(tx, {
            roles: ["INSTALLATORE"],
            supplierId: project.supplierId,
            excludeUserId: user.id,
            payload: {
              type: "PROPOSTA_ACCETTATA",
              title: `Controproposta accettata su ${project.code}`,
              body: `Pianificazione confermata: ${formatRange(counter.startDate, counter.endDate)}.`,
              projectId: project.id,
              link: `/commesse/${project.id}?sezione=pianificazione`,
            },
          });
        });
      });

      refreshProjectPages(project.id);
      return actionOk("Counterproposal accepted: planning confirmed.");
    }

    if (!data.note || data.note.trim().length < 5) {
      throw new AppError("State the reason for the rejection.", {
        fieldErrors: { note: "A reason is required." },
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.planningProposal.update({
        where: { id: counter.id },
        data: {
          status: "RIFIUTATA",
          respondedById: user.id,
          respondedAt: new Date(),
          responseNote: data.note ?? null,
        },
      });
      await tx.project.update({
        where: { id: project.id },
        data: {
          planningStatus: "NON_PIANIFICATA",
          status: "PRONTA_PER_PROPOSTA",
          revisionCount: { increment: 1 },
          version: { increment: 1 },
        },
      });
      await tx.planningRevision.create({
        data: {
          projectId: project.id,
          revisionNumber: project.revisionCount + 1,
          label: "Controproposta rifiutata",
          changeType: "RIFIUTO_CONTROPROPOSTA",
          authorLabel: user.fullName,
          startDate: counter.startDate,
          endDate: counter.endDate,
          motivation: data.note ?? null,
          createdById: user.id,
        },
      });
      await notifyRoles(tx, {
        roles: ["INSTALLATORE"],
        supplierId: project.supplierId,
        excludeUserId: user.id,
        payload: {
          type: "PROPOSTA_RIFIUTATA",
          title: `Controproposta rifiutata su ${project.code}`,
          body: data.note ?? null,
          severity: "AVVISO",
          projectId: project.id,
          link: `/commesse/${project.id}?sezione=pianificazione`,
        },
      });
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "RIFIUTO_CONTROPROPOSTA",
        entity: "PlanningProposal",
        entityId: counter.id,
        entityLabel: project.code,
        summary: data.note ?? "",
      });
    });

    refreshProjectPages(project.id);
    return actionOk("Counterproposal rejected.");
  } catch (error) {
    return toActionResult(error);
  }
}

// -----------------------------------------------------------------------------
// 5. Assegnazione squadra e conferma
// -----------------------------------------------------------------------------

export async function assignTeamAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("pianificazione.assegna_squadra");
    denyInstallerOperationalWrite(user);
    const data = assignmentSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);
    assertVersion(project.version, data.expectedVersion ?? null);

    const detail = await loadProjectDetail(project.id);
    const checks = await runChecksForCandidate({
      project: detail,
      candidate: {
        teamId: data.teamId,
        startDate: data.startDate,
        endDate: data.endDate,
        technicians: data.technicians,
        durationDays: data.durationDays,
      },
    });

    const { overridden } = assertBlocksResolved(checks, user, data.overrideReason);

    const isCompanySide = can(user.role, "pianificazione.modifica");
    const isInstallerSide = isInstallerRole(user.role);

    await withPlanningCapacityLock(async () => {
    await prisma.$transaction(async (tx) => {
      await applyPlan({
        tx,
        user,
        projectId: project.id,
        projectCode: project.code,
        teamId: data.teamId,
        startDate: data.startDate,
        endDate: data.endDate,
        technicians: data.technicians,
        durationDays: data.durationDays,
        confirmedByCompany: isCompanySide,
        // Flag storico: allineato a true lato Azienda (no gate Installatore).
        confirmedBySupplier: true,
        label: "Assegnazione squadra",
        changeType: "ASSEGNAZIONE_SQUADRA",
        motivation: data.note ?? data.overrideReason ?? null,
        skipCapacityAssert: overridden,
      });

      if (overridden) {
        await recordAudit(tx, {
          userId: user.id,
          userLabel: user.fullName,
          action: "OVERRIDE_CONFLITTI",
          entity: "Project",
          entityId: project.id,
          entityLabel: project.code,
          summary: "Pianificazione salvata forzando i blocchi rilevati",
          details: {
            motivazione: data.overrideReason,
            blocchi: checks.filter((c) => c.severity === "BLOCCO").map((c) => c.code),
          },
          status: "NEGATO",
        });
      }

      if (isInstallerSide) {
        await notifyCompanySide(tx, {
          plannerId: project.plannerId,
          excludeUserId: user.id,
          payload: {
            type: "SQUADRA_CAMBIATA",
            title: `Squadra assegnata su ${project.code}`,
            body: `${formatRange(data.startDate, data.endDate)} - in attesa di conferma dell'Azienda.`,
            projectId: project.id,
            link: `/commesse/${project.id}?sezione=pianificazione`,
          },
        });
      } else {
        await notifyRoles(tx, {
          roles: ["INSTALLATORE"],
          supplierId: project.supplierId,
          excludeUserId: user.id,
          payload: {
            type: "SQUADRA_CAMBIATA",
            title: `Pianificazione aggiornata su ${project.code}`,
            body: `${formatRange(data.startDate, data.endDate)}.`,
            projectId: project.id,
            link: `/commesse/${project.id}?sezione=pianificazione`,
          },
        });
      }
    });
    });

    refreshProjectPages(project.id);
    return actionOk(
      overridden
        ? "Planning saved with a recorded override: the exception is in the activity log."
        : "Planning saved.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}

export async function confirmPlanningAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("pianificazione.modifica");
    const projectId = String(formData.get("projectId") ?? "");
    const project = await loadProjectForUser(user, projectId);

    const assignment = await prisma.planningAssignment.findFirst({
      where: { projectId: project.id, status: "ATTIVA", deletedAt: null },
    });
    if (!assignment) {
      throw new AppError("There is no active planning to confirm.");
    }

    await prisma.$transaction(async (tx) => {
      await tx.planningAssignment.update({
        where: { id: assignment.id },
        data: { confirmedByCompany: true, confirmedBySupplier: true },
      });
      await tx.project.update({
        where: { id: project.id },
        data: {
          planningStatus: "CONFERMATA",
          status: project.greenLight ? "GREEN_LIGHT" : "CONFERMATA",
          confirmedAt: project.confirmedAt ?? new Date(),
          isPreplanning: false,
          installerNotConfirmedFlag: false,
          version: { increment: 1 },
        },
      });
      await tx.planningRevision.create({
        data: {
          projectId: project.id,
          revisionNumber: project.revisionCount + 1,
          label: "Conferma finale",
          changeType: "CONFERMA_AZIENDA",
          authorLabel: user.fullName,
          teamId: assignment.teamId,
          startDate: assignment.startDate,
          endDate: assignment.endDate,
          technicians: assignment.technicians,
          durationDays: assignment.durationDays,
          createdById: user.id,
        },
      });
      await tx.project.update({
        where: { id: project.id },
        data: { revisionCount: { increment: 1 } },
      });
      await notifyRoles(tx, {
        roles: ["INSTALLATORE"],
        supplierId: project.supplierId,
        excludeUserId: user.id,
        payload: {
          type: "PROPOSTA_ACCETTATA",
          title: `Pianificazione confermata su ${project.code}`,
          body: formatRange(assignment.startDate, assignment.endDate),
          projectId: project.id,
          link: `/commesse/${project.id}?sezione=pianificazione`,
        },
      });
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "CONFERMA_AZIENDA",
        entity: "PlanningAssignment",
        entityId: assignment.id,
        entityLabel: project.code,
        summary: "Pianificazione confermata dall'Azienda",
      });
    });

    refreshProjectPages(project.id);
    return actionOk("Planning confirmed.");
  } catch (error) {
    return toActionResult(error);
  }
}

// -----------------------------------------------------------------------------
// 6. Spostamento dal calendario
// -----------------------------------------------------------------------------

export async function movePlanningAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("pianificazione.modifica");
    const data = moveAssignmentSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);

    const assignment = await prisma.planningAssignment.findFirst({
      where: { projectId: project.id, status: "ATTIVA", deletedAt: null },
    });
    if (!assignment) throw new AppError("There is no planning to move.");

    const detail = await loadProjectDetail(project.id);
    const checks = await runChecksForCandidate({
      project: detail,
      candidate: {
        teamId: data.teamId,
        startDate: data.startDate,
        endDate: data.endDate,
        technicians: assignment.technicians,
        durationDays: assignment.durationDays,
      },
    });

    const { overridden } = assertBlocksResolved(checks, user, data.overrideReason);

    await withPlanningCapacityLock(async () => {
    await prisma.$transaction(async (tx) => {
      await applyPlan({
        tx,
        user,
        projectId: project.id,
        projectCode: project.code,
        teamId: data.teamId,
        startDate: data.startDate,
        endDate: data.endDate,
        technicians: assignment.technicians,
        durationDays: assignment.durationDays,
        confirmedByCompany: true,
        confirmedBySupplier: assignment.confirmedBySupplier,
        label: "Spostamento pianificazione",
        changeType: "SPOSTAMENTO_PIANIFICAZIONE",
        motivation: data.reason ?? data.overrideReason ?? null,
        skipCapacityAssert: overridden,
      });

      await tx.project.update({
        where: { id: project.id },
        data: {
          postponementCount: { increment: 1 },
          lastPostponeReason: data.reason ?? null,
        },
      });

      await notifyRoles(tx, {
        roles: ["INSTALLATORE"],
        supplierId: project.supplierId,
        excludeUserId: user.id,
        payload: {
          type: "DATA_CAMBIATA",
          title: `Date aggiornate su ${project.code}`,
          body: `Nuovo periodo: ${formatRange(data.startDate, data.endDate)}.`,
          severity: "AVVISO",
          projectId: project.id,
          link: `/commesse/${project.id}?sezione=pianificazione`,
        },
      });
    });
    });

    refreshProjectPages(project.id);
    return actionOk(
      overridden
        ? "Move saved with a recorded override."
        : "Planning moved.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}

// -----------------------------------------------------------------------------
// 7. Forza Planning (Green Light resta solo come dato storico interno)
// -----------------------------------------------------------------------------

export async function forcePlanningAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("force_planning.esegui");
    denyInstallerOperationalWrite(user);
    const data = forcePlanningSchema.parse(formToObject(formData));
    const enabled = await settings.forcePlanningEnabled();
    const project = await loadProjectForUser(user, data.projectId);

    const detail = await loadProjectDetail(project.id);
    const { evaluation } = evaluateProjectDetail(detail);
    const active = await prisma.planningAssignment.findFirst({
      where: {
        projectId: project.id,
        status: "ATTIVA",
        deletedAt: null,
        ...(data.assignmentId ? { id: data.assignmentId } : {}),
      },
    });

    const checks = await runChecksForCandidate({
      project: detail,
      candidate: {
        teamId: active?.teamId ?? project.assignedTeamId,
        startDate: active?.startDate ?? project.plannedStart ?? new Date(),
        endDate: active?.endDate ?? project.plannedEnd ?? new Date(),
        technicians: active?.technicians ?? project.technicians ?? 2,
        durationDays: active?.durationDays ?? project.durationDays ?? 1,
      },
    });
    const physical = physicalCapacityChecks(checks);
    if (active) {
      const occupancy = await findTeamCapacityConflict(prisma, {
        teamId: active.teamId,
        projectId: project.id,
        startDate: active.startDate,
        endDate: active.endDate,
      });
      if (occupancy) {
        physical.push({
          code: "SQUADRA_NON_DISPONIBILE",
          severity: "BLOCCO",
          title: `Squadra ${occupancy.teamCode} occupata`,
          detail: `${occupancy.conflictingProjectCode} dal ${formatDay(occupancy.startDate)} al ${formatDay(occupancy.endDate)}.`,
        });
      }
    }

    const decision = decideForcePlanning({
      role: user.role,
      enabled,
      reason: data.reason,
      physicalBlocks: physical,
    });
    if (!decision.allowed) {
      throw new AppError(decision.reason, { code: decision.code });
    }

    const warnings = bypassableForcePlanningWarnings({
      checks,
      missing: evaluation.missing,
    });
    const previousStatus = project.status;
    const nextStatus =
      asProjectStatus(project.status) === "IN_CORSO" ? "IN_CORSO" : "CONFERMATA";

    await prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id: project.id },
        data: {
          greenLight: true,
          greenLightAt: new Date(),
          greenLightById: user.id,
          greenLightForced: true,
          greenLightReason: data.reason.trim(),
          status: nextStatus,
          planningStatus:
            project.planningStatus === "IN_CORSO" ? "IN_CORSO" : "CONFERMATA",
          version: { increment: 1 },
        },
      });

      await tx.planningRevision.create({
        data: {
          projectId: project.id,
          revisionNumber: project.revisionCount + 1,
          label: "Force Planning",
          changeType: "FORZA_PLANNING",
          authorLabel: user.fullName,
          teamId: project.assignedTeamId,
          startDate: project.plannedStart,
          endDate: project.plannedEnd,
          motivation: data.reason.trim(),
          createdById: user.id,
        },
      });
      await tx.project.update({
        where: { id: project.id },
        data: { revisionCount: { increment: 1 } },
      });

      await notifyCompanySide(tx, {
        plannerId: project.plannerId,
        excludeUserId: user.id,
        payload: {
          type: "FORZA_PLANNING",
          title: `Force Planning on ${project.code}`,
          body: `${user.fullName} (${user.role}): ${data.reason.trim()}`,
          severity: "AVVISO",
          category: "FORZA_PLANNING",
          projectId: project.id,
          link: `/commesse/${project.id}`,
        },
      });

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "FORZA_PLANNING",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: `Forza Planning su ${project.code}`,
        details: {
          projectId: project.id,
          allocationId: active?.id ?? null,
          userId: user.id,
          ruolo: user.role,
          motivo: data.reason.trim(),
          warningBypassati: warnings,
          statoPrecedente: previousStatus,
          statoSuccessivo: nextStatus,
        },
      });
    });

    refreshProjectPages(project.id);
    return actionOk(
      "Force Planning confirmed. The reason is in the activity log.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}

/** Legacy endpoint: la Green Light ordinaria non è più un'azione UX. */
export async function grantGreenLightAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const data = formToObject(formData);
  if (data.force === "on" || data.force === "true" || data.force === "1") {
    return forcePlanningAction(_state, formData);
  }
  return {
    ok: false,
    message:
      "Green Light is no longer an operational action. Confirm the planning or, if authorised, use Force Planning.",
    code: "GREEN_LIGHT_RIMOSSA",
  };
}

export async function revokeGreenLightAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("force_planning.esegui");
    denyInstallerOperationalWrite(user);
    const projectId = String(formData.get("projectId") ?? "");
    const reason = String(formData.get("reason") ?? "").trim();
    const project = await loadProjectForUser(user, projectId);

    if (reason.length < 10) {
      throw new AppError("Enter the reason for the revocation (at least 10 characters).", {
        fieldErrors: { reason: "The reason is too short." },
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id: project.id },
        data: {
          greenLight: false,
          greenLightForced: false,
          greenLightReason: null,
          greenLightAt: null,
          greenLightById: null,
          status:
            asPlanningStatus(project.planningStatus) === "CONFERMATA"
              ? "CONFERMATA"
              : asProjectStatus(project.status) === "GREEN_LIGHT"
                ? "CONFERMATA"
                : asProjectStatus(project.status),
          version: { increment: 1 },
        },
      });
      await tx.planningRevision.create({
        data: {
          projectId: project.id,
          revisionNumber: project.revisionCount + 1,
          label: "Force Planning revoked",
          changeType: "FORZA_PLANNING_REVOCATA",
          authorLabel: user.fullName,
          motivation: reason,
          createdById: user.id,
        },
      });
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "FORZA_PLANNING_REVOCATA",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: "Forza Planning revocato",
        details: { motivazione: reason },
      });
    });

    refreshProjectPages(project.id);
    return actionOk("Force Planning revoked.");
  } catch (error) {
    return toActionResult(error);
  }
}

// -----------------------------------------------------------------------------
// 8. Avanzamento e chiusura
// -----------------------------------------------------------------------------


const STATUS_BY_UPDATE: Record<string, string | undefined> = {
  ATTIVITA_INIZIATA: "IN_CORSO",
  ATTIVITA_SOSPESA: "SOSPESA",
  ATTIVITA_RIPRESA: "IN_CORSO",
};

export async function addActivityUpdateAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("avanzamento.aggiorna");
    denyInstallerOperationalWrite(user);
    const data = activityUpdateSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);

    if (
      data.type === "ATTIVITA_INIZIATA" &&
      (await settings.requireGreenLightBeforeStart())
    ) {
      const confirmed =
        project.greenLight ||
        project.planningStatus === "CONFERMATA" ||
        project.planningStatus === "IN_CORSO" ||
        project.status === "CONFERMATA" ||
        project.status === "GREEN_LIGHT" ||
        project.status === "IN_CORSO";
      if (!confirmed) {
        throw new AppError(
          "Work cannot be started without confirmed planning.",
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.activityUpdate.create({
        data: {
          projectId: project.id,
          teamId: project.assignedTeamId,
          type: data.type,
          note: data.note ?? null,
          technicians: data.technicians ?? null,
          progressPercent: data.progressPercent ?? null,
          createdById: user.id,
        },
      });

      const nextStatus = STATUS_BY_UPDATE[data.type];
      await tx.project.update({
        where: { id: project.id },
        data: {
          ...(nextStatus ? { status: nextStatus } : {}),
          ...(data.type === "ATTIVITA_INIZIATA"
            ? {
                actualStart: project.actualStart ?? new Date(),
                planningStatus: "IN_CORSO",
              }
            : {}),
          version: { increment: 1 },
        },
      });

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "AGGIORNAMENTO_ATTIVITA",
        entity: "ActivityUpdate",
        entityId: project.id,
        entityLabel: project.code,
        summary: `Avanzamento: ${data.type}`,
        details: { nota: data.note ?? null },
      });
    });

    refreshProjectPages(project.id);
    return actionOk("Progress recorded.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function completeActivityAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("avanzamento.aggiorna");
    denyInstallerOperationalWrite(user);
    const data = completionSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);
    if (project.status === "COMPLETATA") {
      throw new AppError("This activity is already completed.");
    }
    const installed = parseInstalledQuantityForm(formData);
    if (data.finalOutcome === "NON_ESEGUITA" && installed.positivePosted) {
      throw new AppError("A not-performed outcome cannot record a positive installed quantity.");
    }
    const installedLines = data.finalOutcome === "NON_ESEGUITA" ? [] : installed.lines;
    if (installedLines.length > 0 && !installed.confirmedPerformed) {
      throw new AppError("Confirm that these quantities are work already carried out.");
    }
    if (installedLines.length > 0) {
      const plannedLines = await prisma.projectProductLine.findMany({
        where: { deletedAt: null, technicalData: { projectId: project.id } },
        select: { category: true, description: true, quantity: true },
      });
      const discrepancies = installationDiscrepancies(
        plannedLines.map((line) => ({
          code: line.category.trim().toUpperCase().replace(/\s+/g, "_"),
          label: line.description || line.category,
          quantity: line.quantity,
        })),
        installedLines,
      );
      if (
        discrepancies.length > 0 &&
        String(formData.get("quantityDiscrepancyConfirmed") ?? "") !== "1"
      ) {
        throw new AppError(
          "The recorded quantities differ from the planned quantities. Confirm the mismatch to complete the activity.",
        );
      }
    }

    let recordedNow = false;
    await prisma.$transaction(async (tx) => {
      const current = await tx.project.findUnique({
        where: { id: project.id },
        select: { status: true },
      });
      if (current?.status === "COMPLETATA") {
        throw new AppError("This activity is already completed.");
      }
      await tx.activityUpdate.create({
        data: {
          projectId: project.id,
          teamId: project.assignedTeamId,
          type: "ATTIVITA_COMPLETATA",
          note: data.finalNote ?? null,
          technicians: data.actualTechnicians,
          progressPercent: 100,
          createdById: user.id,
        },
      });

      await tx.project.update({
        where: { id: project.id },
        data: {
          status: "COMPLETATA",
          planningStatus: "COMPLETATA",
          actualEnd: data.actualEnd,
          actualStart: project.actualStart ?? data.actualEnd,
          actualDays: data.actualDays,
          actualTechnicians: data.actualTechnicians,
          finalOutcome: data.finalOutcome,
          finalNote: data.finalNote ?? null,
          version: { increment: 1 },
        },
      });

      await tx.planningAssignment.updateMany({
        where: { projectId: project.id, status: "ATTIVA" },
        data: { status: "SUPERATA", supersededAt: new Date() },
      });

      // I problemi che impattavano la pianificazione vengono chiusi insieme
      // all'attivita', nella stessa transazione.
      await tx.issue.updateMany({
        where: {
          projectId: project.id,
          status: { in: ["APERTO", "IN_GESTIONE"] },
          impactsPlanning: true,
        },
        data: {
          status: "RISOLTO",
          resolvedAt: new Date(),
          resolvedById: user.id,
          resolutionNote: "Chiuso automaticamente al completamento dell'attivita'.",
        },
      });

      await tx.planningRevision.create({
        data: {
          projectId: project.id,
          revisionNumber: project.revisionCount + 1,
          label: "Attivita' completata",
          changeType: "COMPLETAMENTO",
          authorLabel: user.fullName,
          teamId: project.assignedTeamId,
          startDate: project.actualStart,
          endDate: data.actualEnd,
          technicians: data.actualTechnicians,
          durationDays: data.actualDays,
          motivation: data.finalNote ?? null,
          createdById: user.id,
        },
      });

      await notifyCompanySide(tx, {
        plannerId: project.plannerId,
        excludeUserId: user.id,
        payload: {
          type: "PROBLEMA_RISOLTO",
          title: `Attivita' completata su ${project.code}`,
          body: `${data.actualDays} giorni con ${data.actualTechnicians} tecnici.`,
          projectId: project.id,
          link: `/commesse/${project.id}`,
        },
      });

      const alreadyRecorded = await tx.installationQuantity.findMany({
        where: { projectId: project.id, deletedAt: null },
        select: { productCode: true },
      });
      const recordedCodes = new Set(alreadyRecorded.map((row) => row.productCode));
      const linesToRecord = installedLines.filter((line) => !recordedCodes.has(line.productCode));
      recordedNow = linesToRecord.length > 0;
      if (linesToRecord.length > 0) {
        await recordInstallationQuantitiesInTx(
          tx,
          {
            projectId: project.id,
            source: "COMPLETION",
            submissionKey: installed.submissionKey,
            occurredAt: installed.occurredAt ?? data.actualEnd,
            lines: linesToRecord,
            confirmedPerformed: true,
          },
          { id: user.id, fullName: user.fullName, role: user.role },
        );
      }

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "COMPLETAMENTO_ATTIVITA",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: `Attivita' completata il ${formatDay(data.actualEnd)}`,
        details: {
          giorni: data.actualDays,
          tecnici: data.actualTechnicians,
          esito: data.finalOutcome,
          ...(linesToRecord.length > 0
            ? {
                installed: linesToRecord.map((line) => ({
                  productCode: line.productCode,
                  quantity: line.quantity,
                  supplierId: line.supplierId ?? null,
                })),
              }
            : {}),
        },
      });
    });

    refreshProjectPages(project.id);
    return actionOk(
      recordedNow
        ? "Activity completed with installed quantities recorded."
        : "Activity completed without installed quantities recorded.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}
