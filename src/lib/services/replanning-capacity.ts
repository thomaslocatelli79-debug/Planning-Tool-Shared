/**
 * Helper capacita' per ripianificazione: riusa loadTeamCapacityHolds /
 * findOverlappingHold (stesso motore autoritativo).
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { addDays, toDay } from "@/lib/utils/dates";
import {
  findOverlappingHold,
  loadTeamCapacityHolds,
  type CapacityConflict,
  type CapacityHold,
} from "@/lib/services/capacity-guard";

type DbClient = Prisma.TransactionClient | typeof prisma;

export type NextAvailableSlot = {
  teamId: string;
  startDate: Date;
  endDate: Date;
  durationDays: number;
  skippedConflicts: number;
};

export type AlternativeTeamSlot = {
  teamId: string;
  teamCode: string;
  teamName: string;
  supplierId: string | null;
  sameSupplier: boolean;
  startDate: Date;
  endDate: Date;
  technicians: number;
};

function inclusiveEndFromStart(start: Date, durationDays: number): Date {
  const days = Math.max(1, Math.ceil(durationDays));
  return addDays(toDay(start), days - 1);
}

/**
 * Prima data libera per la squadra a partire da requestedStart (finestra limitata).
 */
export async function findNextAvailableSlot(
  client: DbClient,
  params: {
    teamId: string;
    projectId: string;
    requestedStart: Date;
    durationDays: number;
    /** Giorni massimi di scansione in avanti (default 90). */
    searchWindowDays?: number;
    excludeReturnVisitId?: string;
    excludeAvailabilityId?: string;
    excludeAssignmentId?: string;
    collideWithSameProject?: boolean;
  },
): Promise<NextAvailableSlot | null> {
  const windowDays = params.searchWindowDays ?? 90;
  const durationDays = Math.max(1, params.durationDays);
  const from = toDay(params.requestedStart);
  const windowEnd = addDays(from, windowDays + durationDays);

  const holds = await loadTeamCapacityHolds(client, {
    teamId: params.teamId,
    startDate: from,
    endDate: windowEnd,
    excludeProjectId: params.collideWithSameProject
      ? undefined
      : params.projectId,
    excludeReturnVisitId: params.excludeReturnVisitId,
    excludeAvailabilityId: params.excludeAvailabilityId,
    excludeAssignmentId: params.excludeAssignmentId,
  });

  let skipped = 0;
  for (let offset = 0; offset <= windowDays; offset++) {
    const startDate = addDays(from, offset);
    const endDate = inclusiveEndFromStart(startDate, durationDays);
    const hit = findOverlappingHold(
      {
        projectId: params.projectId,
        startDate,
        endDate,
        collideWithSameProject: params.collideWithSameProject,
      },
      holds,
    );
    if (!hit) {
      return {
        teamId: params.teamId,
        startDate,
        endDate,
        durationDays,
        skippedConflicts: skipped,
      };
    }
    skipped += 1;
  }
  return null;
}

/**
 * Squadre alternative (stesso fornitore prioritario) con prima disponibilita'.
 */
export async function findAlternativeTeams(
  client: DbClient,
  params: {
    projectId: string;
    supplierId: string | null;
    excludeTeamId: string;
    requestedStart: Date;
    durationDays: number;
    technicians: number;
    limit?: number;
    searchWindowDays?: number;
    excludeReturnVisitId?: string;
    excludeAvailabilityId?: string;
    excludeAssignmentId?: string;
    collideWithSameProject?: boolean;
  },
): Promise<AlternativeTeamSlot[]> {
  const limit = params.limit ?? 5;
  const teams = await client.team.findMany({
    where: {
      deletedAt: null,
      isActive: true,
      id: { not: params.excludeTeamId },
      ...(params.supplierId ? { supplierId: params.supplierId } : {}),
    },
    select: {
      id: true,
      code: true,
      name: true,
      supplierId: true,
      defaultTechnicians: true,
    },
    orderBy: { code: "asc" },
    take: 40,
  });

  const suitable = teams.filter(
    (t) => (t.defaultTechnicians ?? 2) >= params.technicians,
  );

  const results: AlternativeTeamSlot[] = [];
  for (const team of suitable) {
    const slot = await findNextAvailableSlot(client, {
      teamId: team.id,
      projectId: params.projectId,
      requestedStart: params.requestedStart,
      durationDays: params.durationDays,
      searchWindowDays: params.searchWindowDays,
      excludeReturnVisitId: params.excludeReturnVisitId,
      excludeAvailabilityId: params.excludeAvailabilityId,
      excludeAssignmentId: params.excludeAssignmentId,
      collideWithSameProject: params.collideWithSameProject,
    });
    if (!slot) continue;
    results.push({
      teamId: team.id,
      teamCode: team.code,
      teamName: team.name,
      supplierId: team.supplierId,
      sameSupplier: Boolean(
        params.supplierId && team.supplierId === params.supplierId,
      ),
      startDate: slot.startDate,
      endDate: slot.endDate,
      technicians: team.defaultTechnicians ?? params.technicians,
    });
  }

  results.sort((a, b) => {
    if (a.sameSupplier !== b.sameSupplier) return a.sameSupplier ? -1 : 1;
    return a.startDate.getTime() - b.startDate.getTime();
  });

  return results.slice(0, limit);
}

export async function describeConflictWithAlternatives(
  client: DbClient,
  params: {
    conflict: CapacityConflict;
    projectId: string;
    supplierId: string | null;
    teamId: string;
    requestedStart: Date;
    durationDays: number;
    technicians: number;
    excludeReturnVisitId?: string;
    excludeAvailabilityId?: string;
    excludeAssignmentId?: string;
    collideWithSameProject?: boolean;
  },
): Promise<{
  conflict: CapacityConflict;
  firstFreeSameTeam: NextAvailableSlot | null;
  alternativeTeams: AlternativeTeamSlot[];
}> {
  const firstFreeSameTeam = await findNextAvailableSlot(client, {
    teamId: params.teamId,
    projectId: params.projectId,
    requestedStart: params.requestedStart,
    durationDays: params.durationDays,
    excludeReturnVisitId: params.excludeReturnVisitId,
    excludeAvailabilityId: params.excludeAvailabilityId,
    excludeAssignmentId: params.excludeAssignmentId,
    collideWithSameProject: params.collideWithSameProject,
  });
  const alternativeTeams = await findAlternativeTeams(client, {
    projectId: params.projectId,
    supplierId: params.supplierId,
    excludeTeamId: params.teamId,
    requestedStart: params.requestedStart,
    durationDays: params.durationDays,
    technicians: params.technicians,
    excludeReturnVisitId: params.excludeReturnVisitId,
    excludeAvailabilityId: params.excludeAvailabilityId,
    excludeAssignmentId: params.excludeAssignmentId,
    collideWithSameProject: params.collideWithSameProject,
  });
  return {
    conflict: params.conflict,
    firstFreeSameTeam,
    alternativeTeams,
  };
}

/** Espone holds per test unitari. */
export type { CapacityHold };
