/**
 * Dati del calendario condiviso.
 * Una sola query per assegnazioni e disponibilita' nel periodo scelto, con i
 * filtri richiesti dalla pagina.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { projectScopeFilter, type ScopedUser } from "@/lib/domain/permissions";
import { isInstallerRole } from "@/lib/domain/enums";
import { asAvailabilityStatus } from "@/lib/domain/coerce";
import type { AvailabilityStatus } from "@/lib/domain/enums";
import { dayEnd, rangesOverlap, toDay } from "@/lib/utils/dates";

export type CalendarFilters = {
  teamId?: string;
  supplierId?: string;
  plannerId?: string;
  region?: string;
  macroArea?: string;
  status?: string;
  priority?: string;
  soloCritiche?: boolean;
};

export type CalendarItem = {
  assignmentId: string;
  projectId: string;
  projectCode: string;
  title: string;
  customerName: string;
  city: string;
  province: string;
  teamId: string;
  teamCode: string;
  teamName: string;
  teamColor: string;
  startDate: Date;
  endDate: Date;
  durationDays: number;
  technicians: number;
  projectStatus: string;
  planningStatus: string;
  readinessPercent: number;
  readinessStatus: string;
  blockingCount: number;
  greenLight: boolean;
  priority: string;
  openIssues: number;
  confirmedByCompany: boolean;
  confirmedBySupplier: boolean;
};

export type CalendarUnavailability = {
  teamId: string;
  startDate: Date;
  endDate: Date;
  status: AvailabilityStatus;
  technicians: number;
  reason: string | null;
};

export type CalendarTeam = {
  id: string;
  code: string;
  name: string;
  color: string;
  baseCity: string;
  supplierName: string;
  defaultTechnicians: number;
};

export type CalendarData = {
  teams: CalendarTeam[];
  items: CalendarItem[];
  unavailabilities: CalendarUnavailability[];
};

export async function loadCalendar(params: {
  user: ScopedUser;
  from: Date;
  to: Date;
  filters: CalendarFilters;
}): Promise<CalendarData> {
  const { user, filters } = params;
  const from = toDay(params.from);
  const to = dayEnd(params.to);

  const scope = projectScopeFilter(user);

  const projectWhere: Prisma.ProjectWhereInput = {
    deletedAt: null,
    ...(scope.supplierId ? { supplierId: scope.supplierId } : {}),
    ...(filters.supplierId ? { supplierId: filters.supplierId } : {}),
    ...(filters.plannerId ? { plannerId: filters.plannerId } : {}),
    ...(filters.region ? { region: filters.region } : {}),
    ...(filters.macroArea ? { macroArea: filters.macroArea } : {}),
    ...(filters.priority ? { priority: filters.priority } : {}),
    ...(filters.soloCritiche
      ? {
          OR: [
            { blockingCount: { gt: 0 } },
            { greenLight: false },
            { priority: "CRITICA" },
          ],
        }
      : {}),
    status: filters.status ?? { notIn: ["ANNULLATA", "ARCHIVIATA"] },
  };

  const teamWhere: Prisma.TeamWhereInput = {
    deletedAt: null,
    ...(filters.teamId ? { id: filters.teamId } : {}),
    ...(filters.supplierId ? { supplierId: filters.supplierId } : {}),
    ...(isInstallerRole(user.role) && user.supplierId
      ? { supplierId: user.supplierId }
      : {}),
  };

  const [teamRows, assignments, availabilities] = await Promise.all([
    prisma.team.findMany({
      where: teamWhere,
      include: { supplier: { select: { name: true } } },
      orderBy: [{ isActive: "desc" }, { code: "asc" }],
    }),
    prisma.planningAssignment.findMany({
      where: {
        deletedAt: null,
        status: "ATTIVA",
        startDate: { lte: to },
        endDate: { gte: from },
        ...(filters.teamId ? { teamId: filters.teamId } : {}),
        project: projectWhere,
        team: teamWhere,
      },
      include: {
        team: { select: { id: true, code: true, name: true, color: true } },
        project: {
          select: {
            id: true,
            code: true,
            title: true,
            customerName: true,
            city: true,
            province: true,
            status: true,
            planningStatus: true,
            readinessPercent: true,
            readinessStatus: true,
            blockingCount: true,
            greenLight: true,
            priority: true,
            _count: {
              select: {
                issues: {
                  where: { deletedAt: null, status: { in: ["APERTO", "IN_GESTIONE"] } },
                },
              },
            },
          },
        },
      },
      orderBy: { startDate: "asc" },
    }),
    prisma.teamAvailability.findMany({
      where: {
        deletedAt: null,
        startDate: { lte: to },
        endDate: { gte: from },
        team: teamWhere,
        status: { in: ["NON_DISPONIBILE", "PARZIALE"] },
      },
    }),
  ]);

  return {
    teams: teamRows.map((team) => ({
      id: team.id,
      code: team.code,
      name: team.name,
      color: team.color,
      baseCity: team.baseCity,
      supplierName: team.supplier.name,
      defaultTechnicians: team.defaultTechnicians,
    })),
    items: assignments.map((assignment) => ({
      assignmentId: assignment.id,
      projectId: assignment.project.id,
      projectCode: assignment.project.code,
      title: assignment.project.title,
      customerName: assignment.project.customerName,
      city: assignment.project.city,
      province: assignment.project.province,
      teamId: assignment.team.id,
      teamCode: assignment.team.code,
      teamName: assignment.team.name,
      teamColor: assignment.team.color,
      startDate: assignment.startDate,
      endDate: assignment.endDate,
      durationDays: assignment.durationDays,
      technicians: assignment.technicians,
      projectStatus: assignment.project.status,
      planningStatus: assignment.project.planningStatus,
      readinessPercent: assignment.project.readinessPercent,
      readinessStatus: assignment.project.readinessStatus,
      blockingCount: assignment.project.blockingCount,
      greenLight: assignment.project.greenLight,
      priority: assignment.project.priority,
      openIssues: assignment.project._count.issues,
      confirmedByCompany: assignment.confirmedByCompany,
      confirmedBySupplier: assignment.confirmedBySupplier,
    })),
    unavailabilities: availabilities.map((row) => ({
      teamId: row.teamId,
      startDate: row.startDate,
      endDate: row.endDate,
      status: asAvailabilityStatus(row.status),
      technicians: row.technicians,
      reason: row.reason,
    })),
  };
}

/** Vero se la squadra ha una sovrapposizione con un'altra attivita' nel periodo. */
export function hasOverlap(items: CalendarItem[], item: CalendarItem): boolean {
  return items.some(
    (other) =>
      other.assignmentId !== item.assignmentId &&
      other.teamId === item.teamId &&
      rangesOverlap(item.startDate, item.endDate, other.startDate, other.endDate),
  );
}
