/**
 * Contesto valutativo della commessa: carica i dati, ricalcola la readiness e
 * produce esito operativo, azioni mancanti e controlli di pianificazione.
 * E' il punto unico usato da schede, dashboard e server action.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  asAvailabilityStatus,
  asFinalOutcome,
  asLiftStatus,
  asMacroArea,
  asPlanningStatus,
  asPriority,
  asProjectStatus,
  asReadinessState,
  asResponsibility,
} from "@/lib/domain/coerce";
import {
  runPlanningChecks,
  type Check,
  type CheckAssignment,
  type CheckAvailability,
  type CheckContext,
} from "@/lib/domain/conflicts";
import {
  type GreenLightEvaluation,
  type LiftInput,
} from "@/lib/domain/greenlight";
import { buildOperationalCheckFromProject } from "@/lib/domain/operational-check";
import {
  isSchedaOperativaComplete,
  schedaCompletionPercent,
  schedaInputFromProject,
} from "@/lib/domain/scheda-operativa";
import { computeOperationalOutcome, type OutcomeResult } from "@/lib/domain/outcome";
import {
  computeReadiness,
  type ReadinessItemInput,
  type ReadinessSummary,
} from "@/lib/domain/readiness";
import { NotFoundError } from "@/lib/errors";

export const projectDetailInclude = {
  planner: { select: { id: true, fullName: true } },
  supplier: { select: { id: true, name: true, code: true } },
  assignedTeam: true,
  createdBy: { select: { fullName: true } },
  greenLightBy: { select: { fullName: true } },
  customerContactedBy: { select: { fullName: true } },
  technicalData: { include: { productLines: { orderBy: { sortOrder: "asc" } } } },
  contacts: { where: { deletedAt: null }, orderBy: { createdAt: "asc" } },
  readiness: { where: { deletedAt: null }, orderBy: { sortOrder: "asc" } },
  lifts: { where: { deletedAt: null }, orderBy: { createdAt: "asc" } },
  proposals: {
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: {
      team: { select: { id: true, code: true, name: true } },
      createdBy: { select: { fullName: true } },
      respondedBy: { select: { fullName: true } },
    },
  },
  assignments: {
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: {
      team: {
        select: {
          id: true,
          code: true,
          name: true,
          supplier: { select: { name: true } },
        },
      },
    },
  },
  revisions: { orderBy: { createdAt: "desc" } },
  issues: {
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: { team: { select: { code: true, name: true } } },
  },
  updates: { where: { deletedAt: null }, orderBy: { occurredAt: "desc" } },
  comments: {
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: { createdBy: { select: { fullName: true } } },
  },
} satisfies Prisma.ProjectInclude;

export type ProjectDetail = Prisma.ProjectGetPayload<{
  include: typeof projectDetailInclude;
}>;

type ReadinessRow = ProjectDetail["readiness"][number];
type LiftRow = ProjectDetail["lifts"][number];

export function toReadinessInputs(rows: ReadinessRow[]): ReadinessItemInput[] {
  return rows.map((row) => ({
    code: row.code,
    label: row.label,
    state: asReadinessState(row.state),
    isBlocking: row.isBlocking,
    responsibility: asResponsibility(row.responsibility),
    dueDate: row.dueDate,
    ownerName: row.ownerName,
  }));
}

export function toLiftInputs(rows: LiftRow[]): LiftInput[] {
  return rows.map((row) => ({
    id: row.id,
    required: row.required,
    isBlocking: row.isBlocking,
    status: asLiftStatus(row.status),
    type: row.type,
    responsibility: asResponsibility(row.responsibility),
  }));
}

export type ProjectEvaluation = {
  readiness: ReadinessSummary;
  evaluation: GreenLightEvaluation;
  outcome: OutcomeResult;
  openBlockingIssues: number;
  openIssues: number;
};

/** Valuta la commessa a partire dai dati gia' caricati. */
export function evaluateProjectDetail(project: ProjectDetail): ProjectEvaluation {
  const legacyReadiness = computeReadiness(toReadinessInputs(project.readiness));
  const openIssues = project.issues.filter(
    (issue) => issue.status === "APERTO" || issue.status === "IN_GESTIONE",
  );
  const openBlockingIssues = openIssues.filter(
    (issue) => issue.impactsPlanning && issue.severity === "CRITICA",
  ).length;

  // v4.1: Check / Green Light da Scheda operativa (non dalla checklist storica).
  const { evaluation, schedaComplete, scheda } =
    buildOperationalCheckFromProject(project);

  const percent = schedaCompletionPercent(scheda);
  const readiness = {
    ...legacyReadiness,
    percent,
    blockingOpen: [],
    blockingOpenCount: 0,
    overall: schedaComplete
      ? ("PRONTA" as const)
      : openBlockingIssues > 0
        ? ("BLOCCATA" as const)
        : ("DA_VERIFICARE" as const),
  };

  const outcome = computeOperationalOutcome({
    status: asProjectStatus(project.status),
    planningStatus: asPlanningStatus(project.planningStatus),
    greenLight: project.greenLight,
    readiness,
    lifts: [],
    evaluation,
    blockingIssuesCount: openBlockingIssues,
  });

  return {
    readiness,
    evaluation,
    outcome,
    openBlockingIssues,
    openIssues: openIssues.length,
  };
}

export async function loadProjectDetail(
  projectId: string,
  options?: { hideInternalComments?: boolean },
): Promise<ProjectDetail> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null },
    include: {
      ...projectDetailInclude,
      comments: {
        where: {
          deletedAt: null,
          ...(options?.hideInternalComments
            ? { visibility: "CONDIVISO_FORNITORE" }
            : {}),
        },
        orderBy: { createdAt: "desc" },
        include: { createdBy: { select: { fullName: true } } },
      },
    },
  });
  if (!project) throw new NotFoundError("The requested project no longer exists.");
  return project;
}

type WriteClient = Prisma.TransactionClient | typeof prisma;

/**
 * Percentuale persistita: preferisce Scheda operativa quando ha progresso
 * (evita che la checklist storica sovrascriva il % scheda).
 */
export function resolvePersistedReadinessPercent(params: {
  checklistPercent: number;
  schedaPercent: number;
  schedaComplete: boolean;
  simplifiedReady: boolean;
}): number {
  const useScheda =
    params.schedaComplete ||
    params.simplifiedReady ||
    params.schedaPercent > 0;
  return useScheda ? params.schedaPercent : params.checklistPercent;
}

/**
 * Ricalcola e salva i campi derivati della commessa: percentuale readiness,
 * blocchi aperti, stato readiness e denormalizzazione del contatto cliente.
 */
export async function recomputeProjectDerived(
  client: WriteClient,
  projectId: string,
): Promise<ReadinessSummary> {
  const items = await client.readinessItem.findMany({
    where: { projectId, deletedAt: null },
    orderBy: { sortOrder: "asc" },
  });

  const summary = computeReadiness(
    items.map((item) => ({
      code: item.code,
      label: item.label,
      state: asReadinessState(item.state),
      isBlocking: item.isBlocking,
      responsibility: asResponsibility(item.responsibility),
      dueDate: item.dueDate,
      ownerName: item.ownerName,
    })),
  );

  const contactItem = items.find((item) => item.code === "CLIENTE_CONTATTATO");

  const project = await client.project.findUnique({
    where: { id: projectId },
    select: {
      hsSiteAccessStatus: true,
      hsDocsStatus: true,
      electricalPreparationsJson: true,
      electricalOtherText: true,
      civilPreparationsJson: true,
      civilOtherText: true,
      otherWorksNote: true,
      deliveryStatus: true,
      unloadingStatus: true,
      liftingResponsibility: true,
      liftingEquipmentTypesJson: true,
      liftingOtherText: true,
      liftingEquipmentOnSiteStatus: true,
      simplifiedReadinessResult: true,
      customerCommunicationStatus: true,
      customerContactedAt: true,
    },
  });

  const scheda = project ? schedaInputFromProject(project) : null;
  const schedaPercent = scheda ? schedaCompletionPercent(scheda) : 0;
  const schedaComplete = scheda ? isSchedaOperativaComplete(scheda) : false;
  const readinessPercent = resolvePersistedReadinessPercent({
    checklistPercent: summary.percent,
    schedaPercent,
    schedaComplete,
    simplifiedReady: project?.simplifiedReadinessResult === "READY",
  });

  // Comunicazione cliente è SoT: non far regredire il flag dalla checklist.
  const contactedFromComm =
    Boolean(project?.customerCommunicationStatus) &&
    project!.customerCommunicationStatus !== "NON_CONTATTATO";
  const customerContacted = contactedFromComm || summary.customerContacted;

  await client.project.update({
    where: { id: projectId },
    data: {
      readinessPercent,
      blockingCount: summary.blockingOpenCount,
      readinessStatus: schedaComplete ? "PRONTA" : summary.overall,
      customerContacted,
      customerContactedAt: customerContacted
        ? (project?.customerContactedAt ??
          contactItem?.confirmedAt ??
          new Date())
        : null,
    },
  });

  return { ...summary, percent: readinessPercent };
}

/** Responsabilita' prevalente dei blocchi aperti, usata dai KPI. */
export function dominantBlockingResponsibility(
  summary: ReadinessSummary,
): ReturnType<typeof asResponsibility> | null {
  if (summary.blockingOpen.length === 0) return null;
  const counts = new Map<string, number>();
  for (const item of summary.blockingOpen) {
    counts.set(item.responsibility, (counts.get(item.responsibility) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return top ? asResponsibility(top[0]) : null;
}

export type BuildCheckContextParams = {
  project: ProjectDetail;
  candidate: {
    teamId: string | null;
    startDate: Date;
    endDate: Date;
    technicians: number | null;
    durationDays: number | null;
  };
  allowSameDayMerge?: boolean;
};

/**
 * Prepara il contesto per il motore di controlli, leggendo disponibilita' e
 * assegnazioni attive della squadra candidata.
 */
export async function buildCheckContext(
  params: BuildCheckContextParams,
): Promise<CheckContext> {
  const { project, candidate } = params;
  const readiness = computeReadiness(toReadinessInputs(project.readiness));

  const team = candidate.teamId
    ? await prisma.team.findFirst({
        where: { id: candidate.teamId, deletedAt: null },
      })
    : null;

  const availabilities: CheckAvailability[] = team
    ? (
        await prisma.teamAvailability.findMany({
          where: { teamId: team.id, deletedAt: null },
        })
      ).map((row) => ({
        startDate: row.startDate,
        endDate: row.endDate,
        status: asAvailabilityStatus(row.status),
        technicians: row.technicians,
        reason: row.reason,
      }))
    : [];

  const otherAssignments: CheckAssignment[] = [];

  if (team) {
    const rows = await prisma.planningAssignment.findMany({
      where: {
        teamId: team.id,
        status: "ATTIVA",
        deletedAt: null,
        projectId: { not: project.id },
        project: {
          deletedAt: null,
          status: { notIn: ["ANNULLATA", "ARCHIVIATA"] },
        },
      },
      include: {
        project: { select: { code: true, city: true, province: true } },
      },
    });
    for (const row of rows) {
      otherAssignments.push({
        projectId: row.projectId,
        projectCode: row.project.code,
        projectCity: row.project.city,
        projectProvince: row.project.province,
        teamId: row.teamId,
        startDate: row.startDate,
        endDate: row.endDate,
      });
    }

    // Ritorni / snag consumano capacita' reale (allineato a capacity-guard).
    const returns = await prisma.returnVisit.findMany({
      where: {
        teamId: team.id,
        deletedAt: null,
        status: { in: ["DA_PIANIFICARE", "PIANIFICATO", "IN_CORSO"] },
        projectId: { not: project.id },
        OR: [
          {
            plannedStart: { lte: candidate.endDate },
            plannedEnd: { gte: candidate.startDate },
          },
          {
            plannedStart: null,
            requestedDate: {
              gte: candidate.startDate,
              lte: candidate.endDate,
            },
          },
        ],
      },
      include: {
        project: { select: { id: true, code: true, city: true, province: true } },
      },
    });
    for (const row of returns) {
      const rStart = row.plannedStart ?? row.requestedDate;
      const rEnd = row.plannedEnd ?? row.requestedDate;
      if (!rStart || !rEnd) continue;
      otherAssignments.push({
        projectId: row.project.id,
        projectCode: `${row.project.code} (${row.type})`,
        projectCity: row.project.city,
        projectProvince: row.project.province,
        teamId: team.id,
        startDate: rStart,
        endDate: rEnd,
      });
    }
  }

  return {
    candidate,
    project: {
      id: project.id,
      code: project.code,
      priority: asPriority(project.priority),
      status: asProjectStatus(project.status),
      planningStatus: asPlanningStatus(project.planningStatus),
      greenLight: project.greenLight,
      earliestDate: project.earliestDate,
      latestDate: project.latestDate,
      hasContractConstraint: Boolean(project.hasContractConstraint),
      province: project.province,
      macroArea: asMacroArea(project.macroArea),
      city: project.city,
    },
    team: team
      ? {
          id: team.id,
          code: team.code,
          name: team.name,
          defaultTechnicians: team.defaultTechnicians,
          isActive: team.isActive,
          province: team.province,
          macroArea: asMacroArea(team.macroArea),
        }
      : null,
    readiness,
    readinessItems: project.readiness.map((item) => ({
      code: item.code,
      label: item.label,
      state: item.state,
      isBlocking: item.isBlocking,
    })),
    lifts: toLiftInputs(project.lifts),
    availabilities,
    otherAssignments,
    allowSameDayMerge: params.allowSameDayMerge,
  };
}

/** Esegue i controlli per una pianificazione candidata. */
export async function runChecksForCandidate(
  params: BuildCheckContextParams,
): Promise<Check[]> {
  const context = await buildCheckContext(params);
  return runPlanningChecks(context);
}

export { asFinalOutcome };
