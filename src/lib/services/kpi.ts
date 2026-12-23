/**
 * Caricamento dei dati per la pagina KPI e per l'export CSV.
 * Il calcolo resta nella funzione pura `domain/kpi`.
 */
import { eachDayOfInterval, isWeekend } from "date-fns";
import { prisma } from "@/lib/db";
import {
  asFinalOutcome,
  asIssueCategory,
  asMacroArea,
  asPriority,
  asProjectStatus,
  asReadinessState,
  asResponsibility,
} from "@/lib/domain/coerce";
import { computeKpi, type KpiProject, type KpiResult } from "@/lib/domain/kpi";
import { computeReadiness } from "@/lib/domain/readiness";
import { dominantBlockingResponsibility } from "@/lib/services/project-context";
import { settings } from "@/lib/services/settings";
import { dayEnd, toDay } from "@/lib/utils/dates";

export type KpiFilters = {
  from: Date;
  to: Date;
  macroArea?: string;
  plannerId?: string;
  teamId?: string;
  supplierId?: string;
};

export type KpiData = {
  result: KpiResult;
  projects: KpiProject[];
  filters: KpiFilters;
  greenLightNoticeDays: number;
};

/** Giornate lavorative teoriche nel periodo (sabato e domenica esclusi). */
function workingDays(from: Date, to: Date): number {
  return eachDayOfInterval({ start: toDay(from), end: toDay(to) }).filter(
    (day) => !isWeekend(day),
  ).length;
}

export async function loadKpi(filters: KpiFilters): Promise<KpiData> {
  const from = toDay(filters.from);
  const to = dayEnd(filters.to);
  const greenLightNoticeDays = await settings.greenLightNoticeDays();

  const projectWhere = {
    deletedAt: null,
    ...(filters.macroArea ? { macroArea: filters.macroArea } : {}),
    ...(filters.plannerId ? { plannerId: filters.plannerId } : {}),
    ...(filters.teamId ? { assignedTeamId: filters.teamId } : {}),
    ...(filters.supplierId ? { supplierId: filters.supplierId } : {}),
    OR: [
      { plannedStart: { gte: from, lte: to } },
      { actualEnd: { gte: from, lte: to } },
      { createdAt: { gte: from, lte: to } },
    ],
  };

  const [projects, issues, teams, returnVisits] = await Promise.all([
    prisma.project.findMany({
      where: projectWhere,
      include: {
        planner: { select: { fullName: true } },
        assignedTeam: { select: { name: true, code: true } },
        readiness: { where: { deletedAt: null } },
      },
    }),
    prisma.issue.findMany({
      where: {
        deletedAt: null,
        createdAt: { gte: from, lte: to },
        project: {
          deletedAt: null,
          ...(filters.supplierId ? { supplierId: filters.supplierId } : {}),
        },
      },
      select: {
        id: true,
        category: true,
        severity: true,
        status: true,
        impactsPlanning: true,
        responsibility: true,
        planningImpact: true,
        followUpType: true,
      },
    }),
    prisma.team.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        ...(filters.teamId ? { id: filters.teamId } : {}),
        ...(filters.supplierId ? { supplierId: filters.supplierId } : {}),
      },
      select: { id: true, name: true, code: true },
    }),
    prisma.returnVisit.findMany({
      where: {
        deletedAt: null,
        status: { not: "ANNULLATO" },
        createdAt: { gte: from, lte: to },
        project: {
          deletedAt: null,
          ...(filters.supplierId ? { supplierId: filters.supplierId } : {}),
        },
      },
      select: { id: true, type: true, issueId: true, status: true, deletedAt: true },
    }),
  ]);

  const capacityDays = workingDays(from, to);

  const kpiProjects: KpiProject[] = projects.map((project) => {
    const readiness = computeReadiness(
      project.readiness.map((item) => ({
        code: item.code,
        label: item.label,
        state: asReadinessState(item.state),
        isBlocking: item.isBlocking,
        responsibility: asResponsibility(item.responsibility),
        dueDate: item.dueDate,
        ownerName: item.ownerName,
      })),
    );

    return {
      id: project.id,
      code: project.code,
      status: asProjectStatus(project.status),
      priority: asPriority(project.priority),
      macroArea: asMacroArea(project.macroArea),
      plannerId: project.plannerId,
      plannerName: project.planner?.fullName ?? null,
      teamId: project.assignedTeamId,
      teamName: project.assignedTeam
        ? `${project.assignedTeam.code} - ${project.assignedTeam.name}`
        : null,
      plannedStart: project.plannedStart,
      plannedEnd: project.plannedEnd,
      durationDays: project.durationDays,
      actualStart: project.actualStart,
      actualEnd: project.actualEnd,
      actualDays: project.actualDays,
      finalOutcome: project.finalOutcome ? asFinalOutcome(project.finalOutcome) : null,
      greenLight: project.greenLight,
      greenLightAt: project.greenLightAt,
      firstProposalAt: project.firstProposalAt,
      confirmedAt: project.confirmedAt,
      revisionCount: project.revisionCount,
      postponementCount: project.postponementCount,
      readinessPercent: project.readinessPercent,
      blockingCount: project.blockingCount,
      blockingResponsibility: dominantBlockingResponsibility(readiness),
    };
  });

  const result = computeKpi({
    projects: kpiProjects,
    issues: issues.map((issue) => ({
      id: issue.id,
      category: asIssueCategory(issue.category),
      severity: issue.severity,
      status: issue.status,
      impactsPlanning: issue.impactsPlanning,
      responsibility: asResponsibility(issue.responsibility),
      planningImpact: issue.planningImpact,
      followUpType: issue.followUpType,
    })),
    returnVisits: returnVisits.map((row) => ({
      id: row.id,
      type: row.type,
      issueId: row.issueId,
      status: row.status,
      deletedAt: row.deletedAt,
    })),
    teams: teams.map((team) => ({
      teamId: team.id,
      teamName: `${team.code} - ${team.name}`,
      capacityDays,
    })),
    periodStart: from,
    periodEnd: to,
    greenLightNoticeDays,
  });

  return { result, projects: kpiProjects, filters, greenLightNoticeDays };
}
