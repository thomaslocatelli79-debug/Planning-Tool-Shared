"use server";

/**
 * Azioni Scheda di lavoro v3 — golden path senza hop di pagina.
 */
import { revalidatePath } from "next/cache";
import { addDays } from "date-fns";
import { z } from "zod";
import { requireActionUser, requireReadyUser, denyInstallerOperationalWrite } from "@/lib/auth/guard";
import { prisma } from "@/lib/db";
import { isInstallerRole } from "@/lib/domain/enums";
import { loadWorkCard, type WorkCardData } from "@/lib/services/work-card";
import { syncProjectCompletion } from "@/lib/services/project-completion";
import {
  CUSTOMER_COMMUNICATION_STATUSES,
} from "@/lib/domain/customer-communication";
import {
  ACCESS_HS_OPTIONS,
  MATERIAL_STATUS_OPTIONS,
  PARTY_RESPONSIBILITY_OPTIONS,
  computeSimplifiedReadiness,
  liftingEquipmentRequired,
  toJsonStringArray,
  type AccessHsStatus,
  type MaterialStatus,
  type PartyResponsibility,
} from "@/lib/domain/simplified-readiness";
import {
  actionOk,
  AppError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { getRequestIp } from "@/lib/request";
import {
  assertProjectVisibleToUser,
  requireSupplierScope,
} from "@/lib/security/scope";
import { recordAudit } from "@/lib/services/audit";
import {
  assertTeamCapacityFree,
  withPlanningCapacityLock,
} from "@/lib/services/capacity-guard";
import { notifyCompanySide, notifyRoles } from "@/lib/services/notifications";
import {
  loadProjectDetail,
  runChecksForCandidate,
} from "@/lib/services/project-context";
import { toDay } from "@/lib/utils/dates";
import {
  listSchedaOperativaGaps,
  schedaInputFromProject,
} from "@/lib/domain/scheda-operativa";
import { applyPlan } from "@/app/actions/planning";

const PLANNING_BLOCK_CODES = new Set([
  "DOPPIA_ASSEGNAZIONE",
  "SOVRAPPOSIZIONE_PARZIALE",
  "SQUADRA_NON_DISPONIBILE",
  "SQUADRA_DISATTIVATA",
  "PERIODO_NON_VALIDO",
  "DATA_PRIMA_DI_PRIMA_DATA_UTILE",
  "DATA_OLTRE_ULTIMA_DATA",
]);

async function findAlternativeStartDate(params: {
  projectId: string;
  teamId: string;
  fromDate: Date;
  durationDays: number;
  technicians: number;
}): Promise<Date | null> {
  const detail = await loadProjectDetail(params.projectId);
  for (let offset = 1; offset <= 21; offset += 1) {
    const start = addDays(params.fromDate, offset);
    const end = addDays(start, Math.max(0, Math.ceil(params.durationDays) - 1));
    const checks = await runChecksForCandidate({
      project: detail,
      candidate: {
        teamId: params.teamId,
        startDate: start,
        endDate: end,
        technicians: params.technicians,
        durationDays: params.durationDays,
      },
    });
    const blocked = checks.some(
      (c) => c.severity === "BLOCCO" && PLANNING_BLOCK_CODES.has(c.code),
    );
    if (!blocked) return start;
  }
  return null;
}

function revalidateWork(projectId: string) {
  revalidatePath("/planning");
  revalidatePath("/da-fare");
  revalidatePath("/notifiche");
  revalidatePath("/commesse");
  revalidatePath(`/commesse/${projectId}`);
}

export async function fetchWorkCardAction(
  projectId: string,
): Promise<{ ok: true; data: WorkCardData } | { ok: false; message: string }> {
  try {
    const user = await requireReadyUser();
    const data = await loadWorkCard(user, projectId);
    // Server Actions: serializzare Date → ISO string per il client
    const serialized = JSON.parse(JSON.stringify(data)) as WorkCardData;
    return { ok: true, data: serialized };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Impossibile aprire la scheda.";
    return { ok: false, message };
  }
}

function multi(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .map(String)
    .filter((v) => v.length > 0);
}

const readinessSchema = z.object({
  projectId: z.string().min(1),
  accessHs: z.enum(ACCESS_HS_OPTIONS),
  otherWorksNote: z.string().max(500).optional().nullable(),
  liftingResponsibility: z.enum(PARTY_RESPONSIBILITY_OPTIONS),
  unloadingResponsibility: z.enum(PARTY_RESPONSIBILITY_OPTIONS),
  materialStatus: z.enum(MATERIAL_STATUS_OPTIONS),
});

export async function saveSimplifiedReadinessAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("readiness.aggiorna");
    denyInstallerOperationalWrite(user);
    const data = readinessSchema.parse(Object.fromEntries(formData.entries()));
    const electrical = multi(formData, "electrical");
    const civil = multi(formData, "civil");
    const liftingTypes = multi(formData, "liftingTypes");

    const project = await prisma.project.findFirst({
      where: { id: data.projectId, deletedAt: null },
    });
    if (!project) throw new AppError("Project not found.");
    await assertProjectVisibleToUser(user, project);

    if (
      liftingEquipmentRequired(data.liftingResponsibility) &&
      liftingTypes.length === 0
    ) {
      throw new AppError("Select at least one lifting-equipment type.");
    }

    const result = computeSimplifiedReadiness({
      accessHs: data.accessHs as AccessHsStatus,
      electrical,
      civil,
      otherWorksNote: data.otherWorksNote,
      liftingResponsibility: data.liftingResponsibility as PartyResponsibility,
      liftingTypes,
      unloadingResponsibility:
        data.unloadingResponsibility as PartyResponsibility,
      materialStatus: data.materialStatus as MaterialStatus,
    });

    const readinessStatus =
      result === "READY"
        ? "PRONTA"
        : result === "BLOCKED"
          ? "BLOCCATA"
          : "DA_VERIFICARE";
    const readinessPercent =
      result === "READY" ? 100 : result === "BLOCKED" ? 40 : 65;

    await prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id: project.id },
        data: {
          simplifiedAccessHsStatus: data.accessHs,
          electricalPreparationsJson: toJsonStringArray(electrical),
          civilPreparationsJson: toJsonStringArray(civil),
          otherWorksNote: data.otherWorksNote || null,
          liftingResponsibility: data.liftingResponsibility,
          liftingEquipmentTypesJson: toJsonStringArray(liftingTypes),
          unloadingResponsibility: data.unloadingResponsibility,
          materialStatus: data.materialStatus,
          simplifiedReadinessResult: result,
          readinessStatus,
          readinessPercent,
          blockingCount: result === "BLOCKED" ? Math.max(1, project.blockingCount) : result === "READY" ? 0 : project.blockingCount,
          version: { increment: 1 },
        },
      });

      // Sync best-effort su item dettagliati chiave
      const mapState =
        result === "READY" ? "VERDE" : result === "BLOCKED" ? "ROSSO" : "GIALLO";
      await tx.readinessItem.updateMany({
        where: {
          projectId: project.id,
          deletedAt: null,
          code: {
            in: [
              "ACCESSO_CANTIERE",
              "HSE_DOCUMENTI",
              "ENERGIA_CANTIERE",
              "OPERE_EDILI",
              "MATERIALE_PRONTO",
              "MEZZI_SOLLEVAMENTO",
            ],
          },
        },
        data: { state: mapState },
      });

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "READINESS_RAPIDA_AGGIORNATA",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: `Readiness rapida → ${result}`,
        ip: await getRequestIp(),
      });
    });

    revalidateWork(project.id);
    return actionOk(`Readiness updated: ${result === "READY" ? "Ready" : result === "BLOCKED" ? "Blocked" : "To be checked"}.`);
  } catch (error) {
    return toActionResult(error);
  }
}

const communicationSchema = z.object({
  projectId: z.string().min(1),
  status: z.enum(CUSTOMER_COMMUNICATION_STATUSES),
  note: z.string().max(500).optional().nullable(),
  /** Data concordata con il cliente (aggiorna pianificazione se diversa). */
  agreedStartDate: z.string().optional().nullable(),
  supplierId: z.string().optional().nullable(),
  teamId: z.string().optional().nullable(),
});

export async function saveCustomerCommunicationAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("pianificazione.modifica");
    if (isInstallerRole(user.role)) {
      throw new AppError("Only the company can update customer communication.");
    }
    const raw = Object.fromEntries(formData.entries());
    const data = communicationSchema.parse({
      ...raw,
      supplierId:
        raw.supplierId === "" || raw.supplierId == null ? null : raw.supplierId,
      teamId: raw.teamId === "" || raw.teamId == null ? null : raw.teamId,
      agreedStartDate:
        raw.agreedStartDate === "" || raw.agreedStartDate == null
          ? null
          : raw.agreedStartDate,
    });
    const project = await prisma.project.findFirst({
      where: { id: data.projectId, deletedAt: null },
      include: {
        assignments: {
          where: { status: "ATTIVA", deletedAt: null },
          take: 1,
        },
      },
    });
    if (!project) throw new AppError("Project not found.");
    await assertProjectVisibleToUser(user, project);

    const accepted = data.status === "ACCETTATO";
    const assignment = project.assignments[0] ?? null;
    const durationDays =
      assignment?.durationDays ?? project.durationDays ?? 1;
    const technicians =
      assignment?.technicians ?? project.technicians ?? 2;

    let supplierId =
      data.supplierId || project.supplierId || null;
    supplierId = (await requireSupplierScope(user, supplierId)) ?? supplierId;

    let teamId =
      data.teamId || assignment?.teamId || project.assignedTeamId || null;
    if (teamId) {
      const team = await prisma.team.findFirst({
        where: { id: teamId, deletedAt: null },
        select: { id: true, supplierId: true, defaultTechnicians: true },
      });
      if (!team) throw new AppError("Crew not found.");
      if (supplierId && team.supplierId !== supplierId) {
        // Cambio fornitore: la squadra vecchia non e' piu' valida.
        teamId = null;
      } else if (!supplierId) {
        supplierId = team.supplierId;
      }
    }

    const currentStart = assignment?.startDate ?? project.plannedStart;
    const agreedStart =
      data.agreedStartDate && data.agreedStartDate.length > 0
        ? toDay(data.agreedStartDate)
        : currentStart;
    const agreedEnd = agreedStart
      ? addDays(agreedStart, Math.max(0, Math.ceil(durationDays) - 1))
      : project.plannedEnd;

    const dateChanged =
      Boolean(agreedStart) &&
      Boolean(currentStart) &&
      agreedStart!.getTime() !== currentStart!.getTime();
    const supplierChanged =
      Boolean(supplierId) && supplierId !== project.supplierId;
    const teamChanged =
      Boolean(teamId) &&
      teamId !== (assignment?.teamId ?? project.assignedTeamId);

    if ((dateChanged || teamChanged) && teamId && agreedStart && agreedEnd) {
      const detail = await loadProjectDetail(project.id);
      const checks = await runChecksForCandidate({
        project: detail,
        candidate: {
          teamId,
          startDate: agreedStart,
          endDate: agreedEnd,
          technicians,
          durationDays,
        },
      });
      const planningBlocks = checks.filter(
        (c) => c.severity === "BLOCCO" && PLANNING_BLOCK_CODES.has(c.code),
      );
      if (planningBlocks.length > 0) {
        const alt = await findAlternativeStartDate({
          projectId: project.id,
          teamId,
          fromDate: agreedStart,
          durationDays,
          technicians,
        });
        const altLabel = alt
          ? alt.toLocaleDateString("en-GB")
          : "none within 21 days";
        throw new AppError(
          `Day already occupied or unavailable: ${planningBlocks.map((c) => c.title).join("; ")}. Suggested alternative date: ${altLabel}.`,
          { code: "GIORNO_OCCUPATO" },
        );
      }
    }

    const teamClearedForSupplier =
      supplierChanged &&
      !teamId &&
      Boolean(assignment?.teamId || project.assignedTeamId);

    await withPlanningCapacityLock(async () => {
    await prisma.$transaction(async (tx) => {
      if (
        (dateChanged || teamChanged || supplierChanged || teamClearedForSupplier) &&
        (teamId || teamClearedForSupplier)
      ) {
        if (teamId && agreedStart && agreedEnd) {
          await assertTeamCapacityFree(tx, {
            teamId,
            projectId: project.id,
            projectCode: project.code,
            startDate: agreedStart,
            endDate: agreedEnd,
            userId: user.id,
            userLabel: user.fullName,
          });
        }
        await tx.planningAssignment.updateMany({
          where: { projectId: project.id, status: "ATTIVA", deletedAt: null },
          data: { status: "SUPERATA", supersededAt: new Date() },
        });
        if (teamId && agreedStart && agreedEnd) {
          await tx.planningAssignment.create({
            data: {
              projectId: project.id,
              teamId,
              startDate: agreedStart,
              endDate: agreedEnd,
              technicians,
              durationDays,
              status: "ATTIVA",
              confirmedByCompany: assignment?.confirmedByCompany ?? false,
              confirmedBySupplier: assignment?.confirmedBySupplier ?? false,
              note: data.note || "Aggiornato da comunicazione cliente",
              createdById: user.id,
            },
          });
        }
      }

      if (supplierChanged) {
        const openPres = await tx.preplanning.findMany({
          where: {
            projectId: project.id,
            deletedAt: null,
            status: { in: ["BOZZA_PREPLANNING", "PREPLANNED", "DA_CONFERMARE"] },
          },
          select: { id: true, teamId: true },
        });
        for (const pre of openPres) {
          const keepTeam =
            pre.teamId &&
            teamId &&
            pre.teamId === teamId &&
            supplierId;
          await tx.preplanning.update({
            where: { id: pre.id },
            data: {
              ...(supplierId ? { supplierId } : {}),
              teamId: keepTeam ? pre.teamId : null,
            },
          });
        }
      }

      await tx.project.update({
        where: { id: project.id },
        data: {
          customerCommunicationStatus: data.status,
          customerCommunicationDate: new Date(),
          customerCommunicationNote: data.note || null,
          customerCommunicationNextAt: accepted ? agreedStart : project.customerCommunicationNextAt,
          customerCommunicationById: user.id,
          customerContacted: data.status !== "NON_CONTATTATO",
          customerContactedAt:
            data.status !== "NON_CONTATTATO" ? new Date() : project.customerContactedAt,
          customerContactedById:
            data.status !== "NON_CONTATTATO" ? user.id : project.customerContactedById,
          agreedDate: accepted
            ? agreedStart ?? project.plannedStart ?? new Date()
            : project.agreedDate,
          customerTargetDate: agreedStart ?? project.customerTargetDate,
          customerNotContactedFlag: data.status === "NON_CONTATTATO",
          ...(supplierId ? { supplierId } : {}),
          assignedTeamId: teamId,
          ...(agreedStart
            ? {
                plannedStart: agreedStart,
                plannedEnd: agreedEnd,
                durationDays,
              }
            : {}),
          version: { increment: 1 },
        },
      });

      if (accepted) {
        await tx.readinessItem.updateMany({
          where: {
            projectId: project.id,
            deletedAt: null,
            code: { in: ["CLIENTE_CONTATTATO", "DATA_CONCORDATA"] },
          },
          data: { state: "VERDE" },
        });
      }

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "COMUNICAZIONE_CLIENTE",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: `Cliente: ${data.status}${dateChanged ? " · data aggiornata" : ""}${supplierChanged ? " · fornitore aggiornato" : ""}`,
        ip: await getRequestIp(),
      });
    });
    });

    if (data.status === "IN_ATTESA_CONFERMA") {
      await notifyRoles(prisma, {
        roles: ["PLANNER", "OPERATIONS_MANAGER"],
        excludeUserId: user.id,
        payload: {
          type: "CLIENTE_IN_ATTESA",
          title: `Conferma cliente richiesta — ${project.code}`,
          body: "In attesa di conferma dal cliente.",
          category: "COMUNICAZIONE",
          priority: "ALTA",
          projectId: project.id,
          link: `/planning?progetto=${project.id}`,
        },
      });
    }

    revalidateWork(project.id);
    revalidatePath("/calendario");
    if (accepted) {
      return actionOk(
        "Customer choice saved: the customer accepted. The Customer bar is updated.",
      );
    }
    return actionOk("Customer choice saved.");
  } catch (error) {
    return toActionResult(error);
  }
}

/** @deprecated v4.2 — conferma installatore rimossa. */
export async function installerAcceptPreplanningAction(
  _prev: ActionResult | null,
  _formData: FormData,
): Promise<ActionResult> {
  return toActionResult(
    new AppError(
      "Installer confirmation is no longer required. Use Propose a change if the dates do not work.",
    ),
  );
}

const suggestSchema = z.object({
  projectId: z.string().min(1),
  startDate: z.string().min(1),
  durationDays: z.coerce.number().min(0.5).max(365).optional(),
  teamId: z.string().min(1).optional(),
  reason: z.string().max(500).optional(),
});

/**
 * Richiesta modifica Installatore: registra proposta date, NON cambia il piano ufficiale.
 */
export async function installerSuggestChangeAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("proposta.rispondi");
    if (!isInstallerRole(user.role)) {
      throw new AppError("This action is reserved for the Installer.");
    }
    const raw = Object.fromEntries(formData.entries());
    const data = suggestSchema.parse(raw);

    const project = await prisma.project.findFirst({
      where: { id: data.projectId, deletedAt: null },
      include: {
        assignments: {
          where: { status: "ATTIVA", deletedAt: null },
          take: 1,
        },
      },
    });
    if (!project) throw new AppError("Project not found.");
    await assertProjectVisibleToUser(user, project);
    await requireSupplierScope(user, project.supplierId);

    const officialStart = project.plannedStart;
    const officialEnd = project.plannedEnd;
    const officialTeam = project.assignedTeamId;
    const assignment = project.assignments[0];
    const teamId = assignment?.teamId || project.assignedTeamId;
    const durationDays =
      data.durationDays ??
      assignment?.durationDays ??
      project.durationDays ??
      1;
    const technicians =
      assignment?.technicians ?? project.technicians ?? 2;
    const proposedTeamId = data.teamId || teamId;

    const start = toDay(data.startDate);
    const end = addDays(start, Math.max(0, Math.ceil(durationDays) - 1));
    const rev =
      (await prisma.planningProposal.count({ where: { projectId: project.id } })) +
      1;

    await prisma.$transaction(async (tx) => {
      await tx.planningProposal.updateMany({
        where: {
          projectId: project.id,
          status: "IN_ATTESA",
          kind: "CONTROPROPOSTA",
          deletedAt: null,
        },
        data: { status: "SUPERATA", supersededAt: new Date() },
      });

      await tx.planningProposal.create({
        data: {
          projectId: project.id,
          revisionNumber: rev,
          kind: "CONTROPROPOSTA",
          status: "IN_ATTESA",
          teamId: proposedTeamId || null,
          startDate: start,
          endDate: end,
          technicians,
          durationDays,
          note: "Richiesta modifica installatore",
          motivation: data.reason?.trim() || "Proposta durata/data",
          createdById: user.id,
        },
      });

      await tx.project.update({
        where: { id: project.id },
        data: {
          planningStatus: "IN_CONTROPROPOSTA",
          status:
            project.status === "GREEN_LIGHT" || project.status === "CONFERMATA"
              ? project.status
              : "CONTROPROPOSTA",
          matrixCategory: "PROPOSTA",
          version: { increment: 1 },
        },
      });

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "RICHIESTA_MODIFICA_INSTALLATORE",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: `Richiesta modifica: data ${data.startDate}, durata ${durationDays}g — ${data.reason?.trim() || "senza nota"}`,
        ip: await getRequestIp(),
      });
    });

    const still = await prisma.project.findUniqueOrThrow({
      where: { id: project.id },
      select: { plannedStart: true, plannedEnd: true, assignedTeamId: true },
    });
    if (
      still.plannedStart?.getTime() !== officialStart?.getTime() ||
      still.plannedEnd?.getTime() !== officialEnd?.getTime() ||
      still.assignedTeamId !== officialTeam
    ) {
      throw new AppError("Integrity check: the request changed the official plan.");
    }

    await notifyCompanySide(prisma, {
      plannerId: project.plannerId,
      excludeUserId: user.id,
      payload: {
        type: "INSTALLATORE_PROPOSTA",
        title: `Richiesta modifica installatore — ${project.code}`,
        body: data.reason?.trim() || `Durata proposta: ${durationDays} giorni`,
        category: "PIANIFICAZIONE",
        priority: "ALTA",
        projectId: project.id,
        link: `/planning?progetto=${project.id}`,
      },
    });

    revalidateWork(project.id);
    return actionOk(
      "Change request sent. The official planning has not changed.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}

const decideSchema = z.object({
  projectId: z.string().min(1),
  proposalId: z.string().min(1),
  decision: z.enum(["ACCEPT", "REJECT", "EDIT_ACCEPT", "MANUAL"]),
  startDate: z.string().optional(),
  durationDays: z.coerce.number().optional(),
  teamId: z.string().optional().nullable(),
  technicians: z.coerce.number().optional(),
  note: z.string().max(500).optional().nullable(),
});

function restoreAfterRequest(project: {
  isPreplanning: boolean;
  planningStatus: string;
  status: string;
  matrixCategory: string | null;
}) {
  return {
    planningStatus: project.isPreplanning
      ? "PREPIANIFICATA"
      : project.planningStatus === "IN_CONTROPROPOSTA"
        ? "PREPIANIFICATA"
        : project.planningStatus,
    status: project.isPreplanning ? "DA_COMPLETARE" : project.status,
    matrixCategory: project.isPreplanning
      ? "PREPLANNING"
      : (project.matrixCategory ?? "PREPLANNING"),
  };
}

/** Planner gestisce "Richieste modifica installatore". */
export async function plannerDecideInstallerProposalAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("proposta.valuta");
    const raw = Object.fromEntries(formData.entries());
    const data = decideSchema.parse({
      ...raw,
      teamId: raw.teamId === "" ? null : raw.teamId,
    });

    const project = await prisma.project.findFirst({
      where: { id: data.projectId, deletedAt: null },
    });
    if (!project) throw new AppError("Project not found.");
    await assertProjectVisibleToUser(user, project);

    const proposal = await prisma.planningProposal.findFirst({
      where: {
        id: data.proposalId,
        projectId: project.id,
        deletedAt: null,
        kind: "CONTROPROPOSTA",
      },
    });
    if (!proposal) throw new AppError("Change request not found.");
    if (proposal.status !== "IN_ATTESA") {
      throw new AppError("This request has already been handled.");
    }

    if (data.decision === "REJECT") {
      const restored = restoreAfterRequest(project);
      await prisma.$transaction(async (tx) => {
        await tx.planningProposal.update({
          where: { id: proposal.id },
          data: {
            status: "RIFIUTATA",
            respondedById: user.id,
            respondedAt: new Date(),
            responseNote: data.note || "Rifiutata dal Planner",
          },
        });
        await tx.project.update({
          where: { id: project.id },
          data: { ...restored, version: { increment: 1 } },
        });
      });

      await notifyRoles(prisma, {
        roles: ["INSTALLATORE", "INSTALLATORE_ADMIN", "INSTALLATORE_USER"],
        supplierId: project.supplierId,
        excludeUserId: user.id,
        payload: {
          type: "PROPOSTA_RIFIUTATA",
          title: `Richiesta modifica rifiutata — ${project.code}`,
          body: data.note || "Richiesta rifiutata. Piano ufficiale invariato.",
          projectId: project.id,
          link: `/planning?progetto=${project.id}`,
        },
      });

      revalidateWork(project.id);
      return actionOk("Request declined. The planning was not changed.");
    }

    if (data.decision === "MANUAL") {
      const restored = restoreAfterRequest(project);
      await prisma.$transaction(async (tx) => {
        await tx.planningProposal.update({
          where: { id: proposal.id },
          data: {
            status: "SUPERATA",
            supersededAt: new Date(),
            respondedById: user.id,
            respondedAt: new Date(),
            responseNote: data.note || "Gestita a mano dal Planner",
          },
        });
        await tx.project.update({
          where: { id: project.id },
          data: { ...restored, version: { increment: 1 } },
        });
        await recordAudit(tx, {
          userId: user.id,
          userLabel: user.fullName,
          action: "RICHIESTA_MODIFICA_GESTITA_A_MANO",
          entity: "Project",
          entityId: project.id,
          entityLabel: project.code,
          summary: "Richiesta modifica chiusa — gestione manuale",
          ip: await getRequestIp(),
        });
      });
      revalidateWork(project.id);
      return actionOk(
        "Request closed. Handle it manually from Planning, with no automatic effect.",
      );
    }

    // ACCEPT o EDIT_ACCEPT
    const start = toDay(
      data.decision === "EDIT_ACCEPT" && data.startDate
        ? data.startDate
        : proposal.startDate.toISOString().slice(0, 10),
    );
    const duration =
      data.decision === "EDIT_ACCEPT" && data.durationDays
        ? data.durationDays
        : (proposal.durationDays ?? 1);
    const end = addDays(start, Math.max(0, Math.ceil(duration) - 1));
    const teamId =
      (data.decision === "EDIT_ACCEPT" ? data.teamId : null) ||
      proposal.teamId ||
      project.assignedTeamId;
    if (!teamId) throw new AppError("A crew is required to accept.");
    const technicians = data.technicians ?? proposal.technicians ?? 2;

    const detail = await loadProjectDetail(project.id);
    const checks = await runChecksForCandidate({
      project: detail,
      candidate: {
        teamId,
        startDate: start,
        endDate: end,
        technicians,
        durationDays: duration,
      },
    });
    const planningBlocks = checks.filter(
      (c) => c.severity === "BLOCCO" && PLANNING_BLOCK_CODES.has(c.code),
    );
    if (planningBlocks.length > 0 && data.decision === "ACCEPT") {
      const alt = await findAlternativeStartDate({
        projectId: project.id,
        teamId,
        fromDate: start,
        durationDays: duration,
        technicians,
      });
      const altLabel = alt
        ? alt.toLocaleDateString("en-GB")
        : "none within 21 days";
      throw new AppError(
        `That day is already taken. Suggested alternative date: ${altLabel}. Use Edit and accept with that date, or Handle manually.`,
        { code: "GIORNO_OCCUPATO" },
      );
    }
    if (planningBlocks.length > 0 && data.decision === "EDIT_ACCEPT") {
      throw new AppError(
        `That day is already taken: ${planningBlocks.map((c) => c.title).join("; ")}. Choose another date or handle it manually.`,
        { code: "GIORNO_OCCUPATO" },
      );
    }

    await withPlanningCapacityLock(async () => {
    await prisma.$transaction(async (tx) => {
      await assertTeamCapacityFree(tx, {
        teamId,
        projectId: project.id,
        projectCode: project.code,
        startDate: start,
        endDate: end,
        userId: user.id,
        userLabel: user.fullName,
      });

      await tx.planningProposal.update({
        where: { id: proposal.id },
        data: {
          status: "ACCETTATA",
          respondedById: user.id,
          respondedAt: new Date(),
          responseNote: data.note || null,
          startDate: start,
          endDate: end,
          teamId,
          technicians,
          durationDays: duration,
        },
      });

      await applyPlan({
        tx,
        user,
        projectId: project.id,
        projectCode: project.code,
        teamId,
        startDate: start,
        endDate: end,
        technicians,
        durationDays: duration,
        sourceProposalId: proposal.id,
        confirmedByCompany: true,
        confirmedBySupplier: true,
        label: "Richiesta modifica installatore accettata",
        changeType: "ACCETTA_CONTROPROPOSTA",
        motivation: data.note || proposal.motivation || proposal.note || null,
      });

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "PLANNER_ACCETTA_RICHIESTA_MODIFICA",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: `Nuove date ufficiali ${start.toISOString().slice(0, 10)}`,
        ip: await getRequestIp(),
      });
    });
    });

    await notifyRoles(prisma, {
      roles: ["INSTALLATORE", "INSTALLATORE_ADMIN", "INSTALLATORE_USER"],
      supplierId: project.supplierId,
      excludeUserId: user.id,
      payload: {
        type: "PROPOSTA_ACCETTATA",
        title: `Planning aggiornato — ${project.code}`,
        body: "Il Planner ha accettato la richiesta di modifica.",
        projectId: project.id,
        link: `/planning?progetto=${project.id}`,
      },
    });

    revalidateWork(project.id);
    return actionOk("Request accepted. The official planning was updated.");
  } catch (error) {
    return toActionResult(error);
  }
}

/** Conferma Planner → verde se scheda operativa + cliente ok (no conferma installatore). */
export async function plannerConfirmPlanningAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("pianificazione.modifica");
    denyInstallerOperationalWrite(user);
    const projectId = String(formData.get("projectId") ?? "");
    const project = await prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
      include: {
        assignments: {
          where: { status: "ATTIVA", deletedAt: null },
          take: 1,
        },
      },
    });
    if (!project) throw new AppError("Project not found.");
    await assertProjectVisibleToUser(user, project);

    const assignment = project.assignments[0];
    if (!assignment && !project.assignedTeamId) {
      throw new AppError("Assign a crew before confirming.");
    }

    const customerAccepted =
      project.customerCommunicationStatus === "ACCETTATO";
    const scheda = schedaInputFromProject(project);
    const missing = [...listSchedaOperativaGaps(scheda)];
    if (!customerAccepted) {
      missing.push({
        code: "CLIENTE",
        label: "Customer still to confirm",
      });
    }
    if (!assignment && !project.assignedTeamId) {
      missing.push({ code: "TEAM", label: "Crew not assigned" });
    }
    if (!assignment && !project.plannedStart) {
      missing.push({ code: "DATES", label: "Official dates missing" });
    }
    if (missing.length > 0) {
      throw new AppError(
        `The installation cannot be confirmed. Missing requirements:\n${missing
          .map((g) => `- ${g.label}`)
          .join("\n")}`,
        { code: "REQUISITI_MANCANTI" },
      );
    }

    await prisma.$transaction(async (tx) => {
      if (assignment) {
        await tx.planningAssignment.update({
          where: { id: assignment.id },
          data: {
            confirmedByCompany: true,
            confirmedBySupplier: true,
          },
        });
      }
      await tx.preplanning.updateMany({
        where: {
          projectId: project.id,
          deletedAt: null,
          status: { in: ["BOZZA_PREPLANNING", "PREPLANNED", "DA_CONFERMARE"] },
        },
        data: {
          status: "CONFERMATO",
          convertedAt: new Date(),
          installerNotConfirmed: false,
          customerNotContacted: false,
        },
      });
      await tx.project.update({
        where: { id: project.id },
        data: {
          isPreplanning: false,
          installerNotConfirmedFlag: false,
          customerNotContactedFlag: false,
          planningStatus: "CONFERMATA",
          status: "CONFERMATA",
          matrixCategory: "CONFERMATO",
          confirmedAt: new Date(),
          version: { increment: 1 },
        },
      });
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "PLANNER_CONFERMA_PIANIFICAZIONE",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: "Pianificazione confermata (check verdi)",
        ip: await getRequestIp(),
      });
    });

    await notifyRoles(prisma, {
      roles: ["INSTALLATORE", "INSTALLATORE_ADMIN", "INSTALLATORE_USER"],
      supplierId: project.supplierId,
      excludeUserId: user.id,
      payload: {
        type: "PIANIFICAZIONE_CONFERMATA",
        title: `Pianificazione confermata — ${project.code}`,
        body: "La prepianificazione e' diventata pianificazione ufficiale.",
        projectId: project.id,
        link: `/planning?progetto=${project.id}`,
      },
    });

    revalidateWork(project.id);
    await syncProjectCompletion(project.id, prisma, {
      userId: user.id,
      userLabel: user.fullName,
    });
    return actionOk("Installation confirmed.");
  } catch (error) {
    return toActionResult(error);
  }
}
