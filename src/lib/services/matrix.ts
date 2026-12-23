/**
 * Planning Matrix (Control Tower): giorni × squadre con capacità,
 * preplanning, ritorni e indicatori di saturazione.
 */
import type { Prisma } from "@prisma/client";
import { addDays, format, isSameDay, isWeekend } from "date-fns";
import { enGB } from "date-fns/locale";
import { prisma } from "@/lib/db";
import { isInstallerRole } from "@/lib/domain/enums";
import {
  MATRIX_CATEGORY_LABELS,
  resolveMatrixCategory,
  type MatrixCategory,
} from "@/lib/domain/matrix-category";
import { projectScopeFilter, type ScopedUser } from "@/lib/domain/permissions";
import { asAvailabilityStatus } from "@/lib/domain/coerce";
import { capacityBlockLabel } from "@/lib/domain/capacity-blocks";
import { dayEnd, inclusiveDays, toDay, weekKey } from "@/lib/utils/dates";

export type MatrixFilters = {
  teamId?: string;
  supplierId?: string;
  plannerId?: string;
  region?: string;
  macroArea?: string;
  status?: string;
  priority?: string;
  customer?: string;
  soloProblemi?: boolean;
  soloPreplanning?: boolean;
  soloGreenLight?: boolean;
  soloRitorni?: boolean;
  soloDaConfermare?: boolean;
  soloSenzaSquadra?: boolean;
  readinessIncompleta?: boolean;
  vista?: string;
};

export type MatrixBlock = {
  id: string;
  kind: "ASSIGNMENT" | "PREPLANNING" | "RETURN" | "AVAILABILITY";
  projectId: string;
  projectCode: string;
  title: string;
  customerName: string;
  city: string;
  teamId: string | null;
  teamCode: string | null;
  teamName: string | null;
  teamColor: string | null;
  supplierId: string | null;
  supplierName: string | null;
  startDate: Date;
  endDate: Date;
  durationDays: number;
  technicians: number;
  category: MatrixCategory;
  categoryLabel: string;
  projectStatus: string;
  planningStatus: string;
  readinessPercent: number;
  readinessStatus: string;
  blockingCount: number;
  greenLight: boolean;
  priority: string;
  openIssues: number;
  isPreplanning: boolean;
  confirmedByCompany: boolean;
  confirmedBySupplier: boolean;
  returnType?: string | null;
  note?: string | null;
  customerCommunicationStatus?: string | null;
  simplifiedReadinessResult?: string | null;
  installerNotConfirmed?: boolean;
  hasPendingInstallerProposal?: boolean;
  availabilityCategory?: string | null;
  availabilityId?: string | null;
  returnVisitId?: string | null;
  allocationId?: string | null;
  authorizedOverlap?: boolean;
  operationalConflict?: boolean;
};

export type MatrixTeamColumn = {
  id: string;
  code: string;
  name: string;
  color: string;
  baseCity: string;
  province: string;
  region: string;
  macroArea: string;
  supplierId: string;
  supplierName: string;
  defaultTechnicians: number;
  availableTechnicians: number;
  availableDays: number;
  plannedDays: number;
  preplannedDays: number;
  confirmedDays: number;
  unavailableDays: number;
  saturationPercent: number;
  capacityTone: "verde" | "giallo" | "rosso" | "grigio";
  nextActivityLabel: string | null;
  availabilityLabel: string;
};

export type MatrixDayRow = {
  date: Date;
  iso: string;
  label: string;
  weekday: string;
  isToday: boolean;
  isWeekend: boolean;
  isHoliday: boolean;
  holidayName: string | null;
  weekKey: string;
  isCurrentWeek: boolean;
};

export type MatrixCapacitySummary = {
  totalCapacityDays: number;
  plannedDays: number;
  preplannedDays: number;
  confirmedDays: number;
  unavailableDays: number;
  saturationPercent: number;
  conflicts: number;
};

export type MatrixData = {
  from: Date;
  to: Date;
  weeks: number;
  days: MatrixDayRow[];
  teams: MatrixTeamColumn[];
  blocks: MatrixBlock[];
  unassigned: MatrixBlock[];
  capacity: MatrixCapacitySummary;
  holidays: { date: Date; name: string }[];
};

function capacityTone(
  saturation: number,
  unavailable: boolean,
): "verde" | "giallo" | "rosso" | "grigio" {
  if (unavailable) return "grigio";
  if (saturation >= 100) return "rosso";
  if (saturation >= 80) return "giallo";
  return "verde";
}

function eachDay(from: Date, to: Date): Date[] {
  const days: Date[] = [];
  let cursor = toDay(from);
  const end = toDay(to);
  while (cursor.getTime() <= end.getTime()) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return days;
}

export async function loadPlanningMatrix(params: {
  user: ScopedUser;
  from: Date;
  weeks?: number;
  filters?: MatrixFilters;
}): Promise<MatrixData> {
  const weeks = Math.min(Math.max(params.weeks ?? 4, 1), 8);
  const from = toDay(params.from);
  const to = addDays(from, weeks * 7 - 1);
  const toEnd = dayEnd(to);
  const filters = params.filters ?? {};
  const scope = projectScopeFilter(params.user);
  const today = toDay(new Date());
  const currentWeek = weekKey(today);

  // Installatore: supplier forzato da sessione (nessun bypass via filtro URL)
  const effectiveSupplierId = isInstallerRole(params.user.role)
    ? params.user.supplierId ?? "__nessun_fornitore__"
    : filters.supplierId;

  const projectWhere: Prisma.ProjectWhereInput = {
    deletedAt: null,
    ...(scope.supplierId ? { supplierId: scope.supplierId } : {}),
    ...(filters.plannerId ? { plannerId: filters.plannerId } : {}),
    ...(filters.region ? { region: filters.region } : {}),
    ...(filters.macroArea ? { macroArea: filters.macroArea } : {}),
    ...(filters.priority ? { priority: filters.priority } : {}),
    ...(filters.customer
      ? { customerName: { contains: filters.customer } }
      : {}),
    ...(filters.soloGreenLight ? { greenLight: true } : {}),
    ...(filters.soloPreplanning ? { isPreplanning: true } : {}),
    ...(filters.soloDaConfermare
      ? {
          OR: [
            { planningStatus: { in: ["IN_PROPOSTA", "IN_CONTROPROPOSTA", "PREPIANIFICATA"] } },
            { status: { in: ["PROPOSTA", "CONTROPROPOSTA", "PRECONFERMATA"] } },
          ],
        }
      : {}),
    ...(filters.readinessIncompleta
      ? { readinessStatus: { not: "PRONTA" } }
      : {}),
    ...(filters.soloProblemi
      ? {
          OR: [
            { blockingCount: { gt: 0 } },
            { issues: { some: { deletedAt: null, status: { in: ["APERTO", "IN_GESTIONE"] } } } },
          ],
        }
      : {}),
    status: filters.status ?? { notIn: ["ANNULLATA", "ARCHIVIATA"] },
  };

  const teamWhere: Prisma.TeamWhereInput = {
    deletedAt: null,
    isActive: true,
    ...(filters.teamId ? { id: filters.teamId } : {}),
    ...(effectiveSupplierId ? { supplierId: effectiveSupplierId } : {}),
  };

  const occupancyOnVisibleTeams: Prisma.ReturnVisitWhereInput =
    filters.teamId || effectiveSupplierId
      ? { team: teamWhere }
      : { OR: [{ team: teamWhere }, { teamId: null }] };

  const [teamRows, assignments, preplannings, returns, availabilities, holidays] =
    await Promise.all([
      prisma.team.findMany({
        where: teamWhere,
        include: { supplier: { select: { id: true, name: true } } },
        orderBy: [{ supplierId: "asc" }, { code: "asc" }],
      }),
      prisma.planningAssignment.findMany({
        where: {
          deletedAt: null,
          status: "ATTIVA",
          startDate: { lte: toEnd },
          endDate: { gte: from },
          ...(filters.teamId ? { teamId: filters.teamId } : {}),
          ...(filters.soloSenzaSquadra ? { teamId: "__none__" } : {}),
          project: projectWhere,
          team: teamWhere,
        },
        include: {
          team: {
            select: {
              id: true,
              code: true,
              name: true,
              color: true,
              supplierId: true,
            },
          },
          project: {
            select: {
              id: true,
              code: true,
              title: true,
              customerName: true,
              city: true,
              status: true,
              planningStatus: true,
              readinessPercent: true,
              readinessStatus: true,
              blockingCount: true,
              greenLight: true,
              greenLightForced: true,
              priority: true,
              isPreplanning: true,
              installerNotConfirmedFlag: true,
              customerCommunicationStatus: true,
              simplifiedReadinessResult: true,
              supplierId: true,
              supplier: { select: { name: true } },
              proposals: {
                where: {
                  deletedAt: null,
                  status: "IN_ATTESA",
                  kind: { in: ["CONTROPROPOSTA", "PROPOSTA"] },
                },
                select: { id: true, kind: true },
                take: 1,
              },
              _count: {
                select: {
                  issues: {
                    where: {
                      deletedAt: null,
                      status: { in: ["APERTO", "IN_GESTIONE"] },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { startDate: "asc" },
      }),
      prisma.preplanning.findMany({
        where: {
          deletedAt: null,
          status: { in: ["BOZZA_PREPLANNING", "PREPLANNED", "DA_CONFERMARE"] },
          startDate: { lte: toEnd },
          endDate: { gte: from },
          project: projectWhere,
          ...(filters.teamId || effectiveSupplierId
            ? { team: teamWhere }
            : { OR: [{ team: teamWhere }, { teamId: null }] }),
        },
        include: {
          team: { select: { id: true, code: true, name: true, color: true, supplierId: true } },
          supplier: { select: { id: true, name: true } },
          project: {
            select: {
              id: true,
              code: true,
              title: true,
              customerName: true,
              city: true,
              status: true,
              planningStatus: true,
              readinessPercent: true,
              readinessStatus: true,
              blockingCount: true,
              greenLight: true,
              greenLightForced: true,
              priority: true,
              isPreplanning: true,
              installerNotConfirmedFlag: true,
              customerCommunicationStatus: true,
              simplifiedReadinessResult: true,
              proposals: {
                where: {
                  deletedAt: null,
                  status: "IN_ATTESA",
                  kind: { in: ["CONTROPROPOSTA", "PROPOSTA"] },
                },
                select: { id: true, kind: true },
                take: 1,
              },
              _count: {
                select: {
                  issues: {
                    where: {
                      deletedAt: null,
                      status: { in: ["APERTO", "IN_GESTIONE"] },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { startDate: "asc" },
      }),
      prisma.returnVisit.findMany({
        where: {
          deletedAt: null,
          status: { in: ["DA_PIANIFICARE", "PIANIFICATO", "IN_CORSO"] },
          ...(filters.soloRitorni ? {} : {}),
          ...(isInstallerRole(params.user.role)
            ? {
                OR: [
                  { project: projectWhere },
                  { supplierId: effectiveSupplierId },
                  { team: { supplierId: effectiveSupplierId ?? "__nessun_fornitore__" } },
                ],
              }
            : { project: projectWhere }),
          AND: [
            {
              OR: [
                {
                  plannedStart: { lte: toEnd },
                  plannedEnd: { gte: from },
                },
                {
                  plannedStart: null,
                  requestedDate: { gte: from, lte: toEnd },
                },
              ],
            },
            occupancyOnVisibleTeams,
          ],
        },
        include: {
          team: { select: { id: true, code: true, name: true, color: true, supplierId: true } },
          supplier: { select: { id: true, name: true } },
          project: {
            select: {
              id: true,
              code: true,
              title: true,
              customerName: true,
              city: true,
              status: true,
              planningStatus: true,
              readinessPercent: true,
              readinessStatus: true,
              blockingCount: true,
              greenLight: true,
              greenLightForced: true,
              priority: true,
              isPreplanning: true,
              installerNotConfirmedFlag: true,
              customerCommunicationStatus: true,
              simplifiedReadinessResult: true,
              proposals: {
                where: {
                  deletedAt: null,
                  status: "IN_ATTESA",
                },
                select: { id: true, kind: true },
                take: 1,
              },
              _count: {
                select: {
                  issues: {
                    where: {
                      deletedAt: null,
                      status: { in: ["APERTO", "IN_GESTIONE"] },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { plannedStart: "asc" },
      }),
      prisma.teamAvailability.findMany({
        where: {
          deletedAt: null,
          startDate: { lte: toEnd },
          endDate: { gte: from },
          team: teamWhere,
        },
      }),
      prisma.holiday.findMany({
        where: {
          status: "ATTIVA",
          date: { gte: from, lte: toEnd },
        },
        orderBy: { date: "asc" },
      }),
    ]);

  const holidayMap = new Map(
    holidays.map((h) => [toDay(h.date).toISOString(), h.name]),
  );

  const days: MatrixDayRow[] = eachDay(from, to).map((date) => {
    const iso = format(date, "yyyy-MM-dd");
    const key = weekKey(date);
    const holidayName = holidayMap.get(date.toISOString()) ?? null;
    return {
      date,
      iso,
      label: format(date, "d MMM", { locale: enGB }),
      weekday: format(date, "EEE", { locale: enGB }),
      isToday: isSameDay(date, today),
      isWeekend: isWeekend(date),
      isHoliday: Boolean(holidayName),
      holidayName,
      weekKey: key,
      isCurrentWeek: key === currentWeek,
    };
  });

  const dayCount = days.length || 1;

  const assignmentBlocks: MatrixBlock[] = assignments.map((a) => {
    const hasPendingInstallerProposal = a.project.proposals.some(
      (p) => p.kind === "CONTROPROPOSTA",
    );
    const category = resolveMatrixCategory({
      isPreplanning: a.project.isPreplanning,
      planningStatus: a.project.planningStatus,
      projectStatus: a.project.status,
      greenLight: a.project.greenLight,
      greenLightForced: a.project.greenLightForced,
      blockingCount: a.project.blockingCount,
      openIssues: a.project._count.issues,
      priority: a.project.priority,
      customerCommunicationStatus: a.project.customerCommunicationStatus,
      installerNotConfirmed: a.project.installerNotConfirmedFlag,
      hasPendingInstallerProposal,
      simplifiedReadinessResult: a.project.simplifiedReadinessResult,
      operationalConflict: a.operationalConflict,
    });
    return {
      id: `asg-${a.id}`,
      kind: "ASSIGNMENT" as const,
      projectId: a.project.id,
      projectCode: a.project.code,
      title: a.project.title,
      customerName: a.project.customerName,
      city: a.project.city,
      teamId: a.team.id,
      teamCode: a.team.code,
      teamName: a.team.name,
      teamColor: a.team.color,
      supplierId: a.team.supplierId,
      supplierName:
        teamRows.find((t) => t.id === a.team.id)?.supplier.name ??
        a.project.supplier?.name ??
        null,
      startDate: a.startDate,
      endDate: a.endDate,
      durationDays: a.durationDays,
      technicians: a.technicians,
      category,
      categoryLabel: MATRIX_CATEGORY_LABELS[category],
      projectStatus: a.project.status,
      planningStatus: a.project.planningStatus,
      readinessPercent: a.project.readinessPercent,
      readinessStatus: a.project.readinessStatus,
      blockingCount: a.project.blockingCount,
      greenLight: a.project.greenLight,
      priority: a.project.priority,
      openIssues: a.project._count.issues,
      isPreplanning: a.project.isPreplanning,
      confirmedByCompany: a.confirmedByCompany,
      confirmedBySupplier: a.confirmedBySupplier,
      customerCommunicationStatus: a.project.customerCommunicationStatus,
      simplifiedReadinessResult: a.project.simplifiedReadinessResult,
      installerNotConfirmed: a.project.installerNotConfirmedFlag,
      hasPendingInstallerProposal,
      allocationId: a.id,
      authorizedOverlap: a.authorizedOverlap,
      operationalConflict: a.operationalConflict,
    };
  });

  const preplanningBlocks: MatrixBlock[] = preplannings
    .filter((p) => {
      // Evita doppioni se già c'è assignment attivo sulla stessa finestra/squadra
      return !assignmentBlocks.some(
        (b) =>
          b.projectId === p.projectId &&
          b.teamId === (p.teamId ?? null) &&
          toDay(b.startDate).getTime() === toDay(p.startDate).getTime(),
      );
    })
    .map((p) => {
      const hasPendingInstallerProposal = p.project.proposals.some(
        (x) => x.kind === "CONTROPROPOSTA",
      );
      const category = resolveMatrixCategory({
        isPreplanning: true,
        planningStatus: "PREPIANIFICATA",
        projectStatus: p.project.status,
        greenLight: false,
        blockingCount: p.project.blockingCount,
        openIssues: p.project._count.issues,
        priority: p.priority,
        customerCommunicationStatus: p.project.customerCommunicationStatus,
        installerNotConfirmed: p.project.installerNotConfirmedFlag,
        hasPendingInstallerProposal,
        simplifiedReadinessResult: p.project.simplifiedReadinessResult,
      });
      return {
        id: `pre-${p.id}`,
        kind: "PREPLANNING" as const,
        projectId: p.project.id,
        projectCode: p.project.code,
        title: p.project.title,
        customerName: p.project.customerName,
        city: p.project.city,
        teamId: p.team?.id ?? null,
        teamCode: p.team?.code ?? null,
        teamName: p.team?.name ?? null,
        teamColor: p.team?.color ?? null,
        supplierId: p.supplierId,
        supplierName: p.supplier.name,
        startDate: p.startDate,
        endDate: p.endDate,
        durationDays: p.durationDays,
        technicians: p.technicians,
        category,
        categoryLabel: MATRIX_CATEGORY_LABELS[category],
        projectStatus: p.project.status,
        planningStatus: "PREPIANIFICATA",
        readinessPercent: p.project.readinessPercent,
        readinessStatus: p.project.readinessStatus,
        blockingCount: p.project.blockingCount,
        greenLight: false,
        priority: p.priority,
        openIssues: p.project._count.issues,
        isPreplanning: true,
        confirmedByCompany: false,
        confirmedBySupplier: false,
        note: p.note,
        customerCommunicationStatus: p.project.customerCommunicationStatus,
        simplifiedReadinessResult: p.project.simplifiedReadinessResult,
        installerNotConfirmed: p.project.installerNotConfirmedFlag,
        hasPendingInstallerProposal,
      };
    });

  const returnBlocks: MatrixBlock[] = returns.map((r) => {
    const start = r.plannedStart ?? r.requestedDate ?? from;
    const end = r.plannedEnd ?? addDays(toDay(start), Math.max(0, Math.ceil(r.durationDays) - 1));
    const category = resolveMatrixCategory({
      returnType: r.type,
      projectStatus: r.project.status,
      planningStatus: r.project.planningStatus,
      openIssues: r.project._count.issues,
      blockingCount: r.project.blockingCount,
      priority: r.priority,
    });
    return {
      id: `ret-${r.id}`,
      kind: "RETURN" as const,
      projectId: r.project.id,
      projectCode: r.project.code,
      title: r.project.title,
      customerName: r.project.customerName,
      city: r.project.city,
      teamId: r.team?.id ?? null,
      teamCode: r.team?.code ?? null,
      teamName: r.team?.name ?? null,
      teamColor: r.team?.color ?? null,
      supplierId: r.team?.supplierId ?? r.supplierId,
      supplierName:
        teamRows.find((t) => t.id === r.team?.id)?.supplier.name ??
        r.supplier?.name ??
        null,
      startDate: start,
      endDate: end,
      durationDays: r.durationDays,
      technicians: r.technicians,
      category,
      categoryLabel: MATRIX_CATEGORY_LABELS[category],
      projectStatus: r.project.status,
      planningStatus: r.project.planningStatus,
      readinessPercent: r.project.readinessPercent,
      readinessStatus: r.project.readinessStatus,
      blockingCount: r.project.blockingCount,
      greenLight: r.project.greenLight,
      priority: r.priority,
      openIssues: r.project._count.issues,
      isPreplanning: false,
      confirmedByCompany: false,
      confirmedBySupplier: false,
      returnType: r.type,
      note: r.reason,
      returnVisitId: r.id,
    };
  });

  const availabilityBlocks: MatrixBlock[] = availabilities
    .filter((a) => asAvailabilityStatus(a.status) === "NON_DISPONIBILE")
    .map((a) => {
      const label = capacityBlockLabel(a.category) || a.reason || "Unavailable";
      const team = teamRows.find((t) => t.id === a.teamId);
      return {
        id: `avail-${a.id}`,
        kind: "AVAILABILITY" as const,
        projectId: `__avail__${a.id}`,
        projectCode: label,
        title: label,
        customerName: a.reason || label,
        city: "",
        teamId: a.teamId,
        teamCode: team?.code ?? null,
        teamName: team?.name ?? null,
        teamColor: team?.color ?? null,
        supplierId: team?.supplierId ?? null,
        supplierName: team?.supplier.name ?? null,
        startDate: a.startDate,
        endDate: a.endDate,
        durationDays: inclusiveDays(a.startDate, a.endDate),
        technicians: 0,
        category: "NON_DISPONIBILE" as const,
        categoryLabel: label,
        projectStatus: "",
        planningStatus: "",
        readinessPercent: 0,
        readinessStatus: "",
        blockingCount: 0,
        greenLight: false,
        priority: "",
        openIssues: 0,
        isPreplanning: false,
        confirmedByCompany: false,
        confirmedBySupplier: false,
        note: a.reason,
        availabilityCategory: a.category,
        availabilityId: a.id,
      };
    });

  let blocks = [
    ...assignmentBlocks,
    ...preplanningBlocks,
    ...returnBlocks,
    ...availabilityBlocks,
  ];
  if (filters.soloRitorni) {
    blocks = blocks.filter((b) => b.kind === "RETURN");
  }
  if (filters.soloPreplanning) {
    blocks = blocks.filter((b) => b.kind === "PREPLANNING" || b.isPreplanning);
  }

  const unassigned = blocks.filter((b) => !b.teamId);

  const teams: MatrixTeamColumn[] = teamRows.map((team) => {
    const teamBlocks = blocks.filter((b) => b.teamId === team.id);
    const plannedDays = teamBlocks.reduce(
      (sum, b) => sum + inclusiveDays(b.startDate, b.endDate),
      0,
    );
    const preplannedDays = teamBlocks
      .filter((b) => b.category === "PREPLANNING" || b.isPreplanning)
      .reduce((sum, b) => sum + inclusiveDays(b.startDate, b.endDate), 0);
    const confirmedDays = teamBlocks
      .filter((b) =>
        ["CONFERMATO", "GREEN_LIGHT"].includes(b.category),
      )
      .reduce((sum, b) => sum + inclusiveDays(b.startDate, b.endDate), 0);

    const teamAvails = availabilities.filter((a) => a.teamId === team.id);
    const unavailableDays = teamAvails
      .filter((a) => asAvailabilityStatus(a.status) === "NON_DISPONIBILE")
      .reduce((sum, a) => sum + inclusiveDays(a.startDate, a.endDate), 0);

    const availableDays = Math.max(0, dayCount - unavailableDays);
    const saturation =
      availableDays > 0 ? Math.round((plannedDays / availableDays) * 100) : 100;
    const next = teamBlocks
      .filter((b) => toDay(b.startDate).getTime() >= today.getTime())
      .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())[0];

    const partial = teamAvails.some(
      (a) => asAvailabilityStatus(a.status) === "PARZIALE",
    );
    const unavailable = unavailableDays >= dayCount;

    return {
      id: team.id,
      code: team.code,
      name: team.name,
      color: team.color,
      baseCity: team.baseCity,
      province: team.province,
      region: team.region,
      macroArea: team.macroArea,
      supplierId: team.supplierId,
      supplierName: team.supplier.name,
      defaultTechnicians: team.defaultTechnicians,
      availableTechnicians: team.defaultTechnicians,
      availableDays,
      plannedDays,
      preplannedDays,
      confirmedDays,
      unavailableDays,
      saturationPercent: saturation,
      capacityTone: capacityTone(saturation, unavailable),
      nextActivityLabel: next
        ? `${next.projectCode} · ${format(next.startDate, "d/M")}`
        : null,
      availabilityLabel: unavailable
        ? "Unavailable"
        : partial
          ? "Partially available"
          : "Available",
    };
  });

  const totalCapacity = teams.reduce((s, t) => s + t.availableDays, 0);
  const plannedDays = teams.reduce((s, t) => s + t.plannedDays, 0);
  const preplannedDays = teams.reduce((s, t) => s + t.preplannedDays, 0);
  const confirmedDays = teams.reduce((s, t) => s + t.confirmedDays, 0);
  const unavailableDays = teams.reduce((s, t) => s + t.unavailableDays, 0);

  // Conflitti semplici: più di un blocco confermato sullo stesso team/giorno
  let conflicts = 0;
  for (const team of teams) {
    for (const day of days) {
      const overlapping = blocks.filter(
        (b) =>
          b.teamId === team.id &&
          toDay(b.startDate).getTime() <= day.date.getTime() &&
          toDay(b.endDate).getTime() >= day.date.getTime() &&
          ["CONFERMATO", "GREEN_LIGHT", "PREPLANNING"].includes(b.category),
      );
      if (overlapping.length > 1) conflicts += 1;
    }
  }

  return {
    from,
    to,
    weeks,
    days,
    teams,
    blocks,
    unassigned,
    capacity: {
      totalCapacityDays: totalCapacity,
      plannedDays,
      preplannedDays,
      confirmedDays,
      unavailableDays,
      saturationPercent:
        totalCapacity > 0 ? Math.round((plannedDays / totalCapacity) * 100) : 0,
      conflicts,
    },
    holidays: holidays.map((h) => ({ date: h.date, name: h.name })),
  };
}

export function blocksForCell(
  blocks: MatrixBlock[],
  teamId: string,
  day: Date,
): MatrixBlock[] {
  const t = toDay(day).getTime();
  return blocks.filter(
    (b) =>
      b.teamId === teamId &&
      toDay(b.startDate).getTime() <= t &&
      toDay(b.endDate).getTime() >= t,
  );
}

/** Blocco multi-giorno: true solo sulla prima cella (per rowspan). */
export function isBlockStartOnDay(block: MatrixBlock, day: Date): boolean {
  return isSameDay(toDay(block.startDate), toDay(day));
}
