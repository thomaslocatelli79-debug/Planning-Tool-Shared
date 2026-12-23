/**
 * Dati delle dashboard Operations e Installatore.
 * Le query sono mirate: si contano gli elementi che richiedono attenzione,
 * senza caricare tutto il database.
 */
import { addDays } from "date-fns";
import { prisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/guard";
import { projectScopeFilter } from "@/lib/domain/permissions";
import { settings } from "@/lib/services/settings";
import { rangesOverlap, toDay, weekEnd, weekKey, weekList, weekStart } from "@/lib/utils/dates";

const OPEN_STATUSES = ["APERTO", "IN_GESTIONE"];
const CLOSED_PROJECT_STATUSES = ["COMPLETATA", "ANNULLATA", "ARCHIVIATA"];

export type TeamConflict = {
  teamCode: string;
  teamName: string;
  firstCode: string;
  secondCode: string;
  firstCity: string;
  secondCity: string;
  projectId: string;
};

/** Sovrapposizioni reali tra assegnazioni attive della stessa squadra. */
export async function findTeamConflicts(
  horizonDays = 90,
  supplierId?: string | null,
): Promise<TeamConflict[]> {
  const from = addDays(new Date(), -14);
  const to = addDays(new Date(), horizonDays);

  const assignments = await prisma.planningAssignment.findMany({
    where: {
      status: "ATTIVA",
      deletedAt: null,
      startDate: { lte: to },
      endDate: { gte: from },
      project: {
        deletedAt: null,
        status: { notIn: CLOSED_PROJECT_STATUSES },
        ...(supplierId ? { supplierId } : {}),
      },
      ...(supplierId ? { team: { supplierId } } : {}),
    },
    include: {
      team: { select: { code: true, name: true } },
      project: { select: { id: true, code: true, city: true } },
    },
    orderBy: { startDate: "asc" },
  });

  const byTeam = new Map<string, typeof assignments>();
  for (const assignment of assignments) {
    const list = byTeam.get(assignment.teamId) ?? [];
    list.push(assignment);
    byTeam.set(assignment.teamId, list);
  }

  const conflicts: TeamConflict[] = [];
  for (const list of byTeam.values()) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i]!;
        const b = list[j]!;
        if (rangesOverlap(a.startDate, a.endDate, b.startDate, b.endDate)) {
          conflicts.push({
            teamCode: a.team.code,
            teamName: a.team.name,
            firstCode: a.project.code,
            secondCode: b.project.code,
            firstCity: a.project.city,
            secondCity: b.project.city,
            projectId: a.project.id,
          });
        }
      }
    }
  }
  return conflicts;
}

export async function loadOperationsDashboard(user: CurrentUser) {
  const today = toDay(new Date());
  const scope = projectScopeFilter(user);
  const openProjects = {
    deletedAt: null,
    status: { notIn: CLOSED_PROJECT_STATUSES },
    ...scope,
  };

  const [
    todayList,
    weekCount,
    withoutTeam,
    notConfirmed,
    blocked,
    withoutGreenLight,
    criticalProjects,
    openIssues,
    counterProposals,
    recentChanges,
    teams,
    conflicts,
  ] = await Promise.all([
    prisma.project.findMany({
      where: {
        ...openProjects,
        plannedStart: { lte: today },
        plannedEnd: { gte: today },
      },
      select: {
        id: true,
        code: true,
        customerName: true,
        city: true,
        status: true,
        greenLight: true,
        readinessPercent: true,
        blockingCount: true,
        assignedTeam: { select: { code: true, name: true } },
      },
      orderBy: { plannedStart: "asc" },
      take: 12,
    }),
    prisma.project.count({
      where: {
        ...openProjects,
        plannedStart: { gte: weekStart(today), lte: weekEnd(today) },
      },
    }),
    prisma.project.count({
      where: { ...openProjects, assignedTeamId: null },
    }),
    prisma.project.count({
      where: {
        ...openProjects,
        planningStatus: { in: ["NON_PIANIFICATA", "IN_PROPOSTA", "IN_CONTROPROPOSTA"] },
      },
    }),
    prisma.project.count({
      where: {
        ...openProjects,
        OR: [{ blockingCount: { gt: 0 } }, { readinessStatus: "BLOCCATA" }],
      },
    }),
    prisma.project.count({
      where: {
        ...openProjects,
        greenLight: false,
        planningStatus: { in: ["CONFERMATA", "IN_CORSO"] },
      },
    }),
    prisma.project.count({
      where: { ...openProjects, priority: "CRITICA" },
    }),
    prisma.issue.count({
      where: {
        status: { in: OPEN_STATUSES },
        deletedAt: null,
        project: { deletedAt: null, ...scope },
      },
    }),
    prisma.planningProposal.findMany({
      where: {
        kind: "CONTROPROPOSTA",
        status: "IN_ATTESA",
        deletedAt: null,
        project: { deletedAt: null, ...scope },
      },
      include: {
        project: { select: { id: true, code: true, customerName: true, city: true } },
        team: { select: { code: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.auditLog.count({
      where: { createdAt: { gte: addDays(new Date(), -1) } },
    }),
    prisma.team.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        ...(scope.supplierId ? { supplierId: scope.supplierId } : {}),
      },
      select: {
        id: true,
        code: true,
        name: true,
        defaultTechnicians: true,
        availabilities: {
          where: { deletedAt: null, weekKey: weekKey(today) },
          select: { status: true, technicians: true },
        },
        assignments: {
          where: {
            status: "ATTIVA",
            deletedAt: null,
            startDate: { lte: weekEnd(today) },
            endDate: { gte: weekStart(today) },
          },
          select: { id: true },
        },
      },
      orderBy: { code: "asc" },
    }),
    findTeamConflicts(90, scope.supplierId),
  ]);

  const teamsBusy = teams.filter((team) => team.assignments.length > 0).length;
  const teamsUnavailable = teams.filter(
    (team) => team.availabilities[0]?.status === "NON_DISPONIBILE",
  ).length;
  const teamsAvailable = teams.length - teamsBusy - teamsUnavailable;

  // Carico per settimana e saturazione, sulle prossime 6 settimane.
  const weeks = weekList(today, 6);
  const horizonEnd = weeks[weeks.length - 1]!.end;
  const horizonAssignments = await prisma.planningAssignment.findMany({
    where: {
      status: "ATTIVA",
      deletedAt: null,
      startDate: { lte: horizonEnd },
      endDate: { gte: weeks[0]!.start },
      project: { deletedAt: null, status: { notIn: CLOSED_PROJECT_STATUSES }, ...scope },
    },
    select: {
      teamId: true,
      startDate: true,
      endDate: true,
      durationDays: true,
    },
  });

  const weeklyLoad = weeks.map((week) => ({
    key: week.key,
    label: week.label,
    rangeLabel: week.rangeLabel,
    activities: horizonAssignments.filter((assignment) =>
      rangesOverlap(week.start, week.end, assignment.startDate, assignment.endDate),
    ).length,
  }));

  const saturation = teams
    .map((team) => {
      const days = horizonAssignments
        .filter((assignment) => assignment.teamId === team.id)
        .reduce((acc, assignment) => acc + assignment.durationDays, 0);
      const capacity = 5 * weeks.length;
      return {
        teamId: team.id,
        code: team.code,
        name: team.name,
        days: Math.round(days * 10) / 10,
        capacity,
        percent: Math.round((days / capacity) * 100),
      };
    })
    .sort((a, b) => b.percent - a.percent);

  return {
    todayList,
    weekCount,
    withoutTeam,
    notConfirmed,
    blocked,
    withoutGreenLight,
    criticalProjects,
    openIssues,
    counterProposals,
    recentChanges,
    teamsTotal: teams.length,
    teamsAvailable: Math.max(0, teamsAvailable),
    teamsBusy,
    teamsUnavailable,
    conflicts,
    weeklyLoad,
    saturation,
  };
}

export async function loadInstallerDashboard(user: CurrentUser) {
  const today = toDay(new Date());
  const horizonDays = await settings.upcomingHorizonDays();
  const supplierId = user.supplierId ?? "__nessun_fornitore__";
  const projectScope = {
    deletedAt: null,
    supplierId,
    status: { notIn: CLOSED_PROJECT_STATUSES },
  };

  const [proposals, confirmed, upcoming, openIssues, todayList, teams] =
    await Promise.all([
      prisma.planningProposal.findMany({
        where: {
          kind: "PROPOSTA",
          status: "IN_ATTESA",
          deletedAt: null,
          project: { deletedAt: null, supplierId },
        },
        include: {
          project: {
            select: {
              id: true,
              code: true,
              customerName: true,
              city: true,
              province: true,
              readinessPercent: true,
              blockingCount: true,
            },
          },
          team: { select: { code: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.project.count({
        where: { ...projectScope, planningStatus: "CONFERMATA" },
      }),
      prisma.project.findMany({
        where: {
          ...projectScope,
          plannedStart: { gte: today, lte: addDays(today, horizonDays) },
        },
        select: {
          id: true,
          code: true,
          customerName: true,
          city: true,
          province: true,
          plannedStart: true,
          plannedEnd: true,
          technicians: true,
          durationDays: true,
          greenLight: true,
          readinessPercent: true,
          blockingCount: true,
          status: true,
          assignedTeam: { select: { code: true, name: true } },
        },
        orderBy: { plannedStart: "asc" },
        take: 15,
      }),
      prisma.issue.count({
        where: {
          status: { in: OPEN_STATUSES },
          deletedAt: null,
          project: { deletedAt: null, supplierId },
        },
      }),
      prisma.project.findMany({
        where: {
          ...projectScope,
          plannedStart: { lte: today },
          plannedEnd: { gte: today },
        },
        select: {
          id: true,
          code: true,
          customerName: true,
          city: true,
          greenLight: true,
          status: true,
          assignedTeam: { select: { code: true, name: true } },
        },
      }),
      prisma.team.findMany({
        where: { deletedAt: null, isActive: true, supplierId },
        select: {
          id: true,
          code: true,
          name: true,
          availabilities: {
            where: {
              deletedAt: null,
              weekKey: { in: [weekKey(today), weekKey(addDays(today, 7))] },
            },
            select: { weekKey: true, status: true },
          },
        },
        orderBy: { code: "asc" },
      }),
    ]);

  const teamsToUpdate = teams.filter((team) => team.availabilities.length < 2);

  return {
    proposals,
    confirmed,
    upcoming,
    openIssues,
    todayList,
    teamsToUpdate,
    teamsTotal: teams.length,
  };
}
