/**
 * Guardia capacita' multi-planner: evita doppie prenotazioni sulla stessa squadra.
 *
 * Modello business (preservato):
 * - Assegnazione ATTIVA (anche da prepianificazione) = riserva HARD.
 * - Ritorni/Snag pianificati o con data richiesta = riserva HARD.
 * - Proposte Installatore IN_ATTESA = NON riservano capacita' ufficiale.
 *
 * Strategia race (SQLite single-server):
 * 1) mutex di processo sulle operazioni di capacita';
 * 2) re-read overlap dentro la stessa transaction di scrittura.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { formatDay, rangesOverlap } from "@/lib/utils/dates";
import { recordAudit } from "@/lib/services/audit";

type DbClient = Prisma.TransactionClient | typeof prisma;

export type CapacityConflict = {
  teamId: string;
  teamCode: string;
  teamName: string;
  conflictingProjectCode: string;
  conflictingProjectId: string;
  conflictingAssignmentId?: string;
  plannerLabel: string | null;
  startDate: Date;
  endDate: Date;
  kind: "ASSEGNAZIONE" | "RITORNO" | "PREPLANNING" | "INDISPONIBILITA";
};

export class PlanningCapacityConflictError extends AppError {
  readonly conflict: CapacityConflict;

  constructor(conflict: CapacityConflict) {
    const lines = [
      "Planning conflict",
      "The selected crew has been booked in the meantime.",
      `Crew: ${conflict.teamCode} — ${conflict.teamName}`,
      `Conflicting project: ${conflict.conflictingProjectCode}`,
      conflict.plannerLabel
        ? `Planner: ${conflict.plannerLabel}`
        : null,
      `Date: ${formatDay(conflict.startDate)} → ${formatDay(conflict.endDate)}`,
      "Actions: Update planning · Change crew · Change dates · Cancel",
    ].filter(Boolean);
    super(lines.join("\n"), { code: "CONFLITTO_PIANIFICAZIONE" });
    this.name = "PlanningCapacityConflictError";
    this.conflict = conflict;
  }
}

export type CapacityHold = {
  projectId: string;
  projectCode: string;
  plannerLabel: string | null;
  startDate: Date;
  endDate: Date;
  kind: CapacityConflict["kind"];
  assignmentId?: string;
  holdId?: string;
  overlapGroupId?: string | null;
};

export type CapacityExclude = {
  projectId?: string;
  assignmentId?: string;
  returnVisitId?: string;
  availabilityId?: string;
  /** Se true, i hold della stessa commessa (es. planning principale vs Ritorno) restano conflitti. */
  collideWithSameProject?: boolean;
};

/** Pure: primo hold sovrapposto (escluso projectId corrente, salvo collideWithSameProject). */
export function findOverlappingHold(
  candidate: {
    projectId: string;
    startDate: Date;
    endDate: Date;
    collideWithSameProject?: boolean;
  },
  holds: CapacityHold[],
): CapacityHold | null {
  for (const hold of holds) {
    if (!candidate.collideWithSameProject && hold.projectId === candidate.projectId) {
      continue;
    }
    if (
      rangesOverlap(
        candidate.startDate,
        candidate.endDate,
        hold.startDate,
        hold.endDate,
      )
    ) {
      return hold;
    }
  }
  return null;
}

/**
 * Carica gli impegni HARD della squadra nel periodo (assegnazioni + ritorni +
 * prepianificazioni aperte con squadra).
 */
export async function loadTeamCapacityHolds(
  client: DbClient,
  params: {
    teamId: string;
    startDate: Date;
    endDate: Date;
    excludeProjectId?: string;
    excludeAssignmentId?: string;
    excludeReturnVisitId?: string;
    excludeAvailabilityId?: string;
  },
): Promise<CapacityHold[]> {
  const {
    teamId,
    startDate,
    endDate,
    excludeProjectId,
    excludeAssignmentId,
    excludeReturnVisitId,
    excludeAvailabilityId,
  } = params;
  const holds: CapacityHold[] = [];

  const assignments = await client.planningAssignment.findMany({
    where: {
      teamId,
      status: "ATTIVA",
      deletedAt: null,
      ...(excludeProjectId ? { projectId: { not: excludeProjectId } } : {}),
      ...(excludeAssignmentId ? { id: { not: excludeAssignmentId } } : {}),
      startDate: { lte: endDate },
      endDate: { gte: startDate },
      project: {
        deletedAt: null,
        status: { notIn: ["ANNULLATA", "ARCHIVIATA"] },
      },
    },
    include: {
      project: {
        select: {
          id: true,
          code: true,
          planner: { select: { fullName: true } },
        },
      },
    },
  });

  for (const row of assignments) {
    holds.push({
      projectId: row.project.id,
      projectCode: row.project.code,
      plannerLabel: row.project.planner?.fullName ?? null,
      startDate: row.startDate,
      endDate: row.endDate,
      kind: "ASSEGNAZIONE",
      assignmentId: row.id,
      holdId: row.id,
      overlapGroupId: row.overlapGroupId,
    });
  }

  const returns = await client.returnVisit.findMany({
    where: {
      teamId,
      deletedAt: null,
      status: { in: ["DA_PIANIFICARE", "PIANIFICATO", "IN_CORSO"] },
      ...(excludeProjectId ? { projectId: { not: excludeProjectId } } : {}),
      ...(excludeReturnVisitId ? { id: { not: excludeReturnVisitId } } : {}),
      OR: [
        {
          plannedStart: { lte: endDate },
          plannedEnd: { gte: startDate },
        },
        {
          plannedStart: null,
          requestedDate: { gte: startDate, lte: endDate },
        },
      ],
    },
    include: {
      project: {
        select: {
          id: true,
          code: true,
          planner: { select: { fullName: true } },
        },
      },
    },
  });

  for (const row of returns) {
    const rStart = row.plannedStart ?? row.requestedDate;
    const rEnd = row.plannedEnd ?? row.requestedDate;
    if (!rStart || !rEnd) continue;
    if (!rangesOverlap(startDate, endDate, rStart, rEnd)) continue;
    holds.push({
      projectId: row.project.id,
      projectCode: `${row.project.code} (${row.type})`,
      plannerLabel: row.project.planner?.fullName ?? null,
      startDate: rStart,
      endDate: rEnd,
      kind: "RITORNO",
      holdId: row.id,
    });
  }

  // Prepianificazioni con squadra ma senza assignment ATTIVA (edge).
  const openPres = await client.preplanning.findMany({
    where: {
      teamId,
      deletedAt: null,
      status: { in: ["BOZZA_PREPLANNING", "PREPLANNED", "DA_CONFERMARE"] },
      ...(excludeProjectId ? { projectId: { not: excludeProjectId } } : {}),
      startDate: { lte: endDate },
      endDate: { gte: startDate },
      project: {
        deletedAt: null,
        status: { notIn: ["ANNULLATA", "ARCHIVIATA"] },
        // Se esiste gia' assignment ATTIVA, e' gia' in holds.
        assignments: {
          none: { status: "ATTIVA", deletedAt: null },
        },
      },
    },
    include: {
      project: {
        select: {
          id: true,
          code: true,
          planner: { select: { fullName: true } },
        },
      },
    },
  });

  for (const row of openPres) {
    holds.push({
      projectId: row.project.id,
      projectCode: row.project.code,
      plannerLabel: row.project.planner?.fullName ?? null,
      startDate: row.startDate,
      endDate: row.endDate,
      kind: "PREPLANNING",
      holdId: row.id,
    });
  }

  const unavail = await client.teamAvailability.findMany({
    where: {
      teamId,
      deletedAt: null,
      status: "NON_DISPONIBILE",
      startDate: { lte: endDate },
      endDate: { gte: startDate },
    },
    select: {
      id: true,
      startDate: true,
      endDate: true,
      reason: true,
      category: true,
    },
  });
  for (const row of unavail) {
    if (excludeAvailabilityId && row.id === excludeAvailabilityId) continue;
    const label = row.category || row.reason || "Indisponibile";
    holds.push({
      projectId: `__avail__${row.id}`,
      projectCode: String(label),
      plannerLabel: null,
      startDate: row.startDate,
      endDate: row.endDate,
      kind: "INDISPONIBILITA",
      holdId: row.id,
    });
  }

  return holds;
}

export async function findTeamCapacityConflict(
  client: DbClient,
  params: {
    teamId: string;
    projectId: string;
    startDate: Date;
    endDate: Date;
    excludeAssignmentId?: string;
    excludeReturnVisitId?: string;
    excludeAvailabilityId?: string;
    collideWithSameProject?: boolean;
  },
): Promise<CapacityConflict | null> {
  const team = await client.team.findFirst({
    where: { id: params.teamId, deletedAt: null },
    select: { id: true, code: true, name: true, isActive: true },
  });
  if (!team) return null;

  if (!team.isActive) {
    return {
      teamId: team.id,
      teamCode: team.code,
      teamName: team.name,
      conflictingProjectCode: "Squadra disattivata",
      conflictingProjectId: `__team_off__${team.id}`,
      plannerLabel: null,
      startDate: params.startDate,
      endDate: params.endDate,
      kind: "INDISPONIBILITA",
    };
  }

  const holds = await loadTeamCapacityHolds(client, {
    teamId: params.teamId,
    startDate: params.startDate,
    endDate: params.endDate,
    excludeProjectId: params.collideWithSameProject
      ? undefined
      : params.projectId,
    excludeAssignmentId: params.excludeAssignmentId,
    excludeReturnVisitId: params.excludeReturnVisitId,
    excludeAvailabilityId: params.excludeAvailabilityId,
  });

  const hit = findOverlappingHold(
    {
      projectId: params.projectId,
      startDate: params.startDate,
      endDate: params.endDate,
      collideWithSameProject: params.collideWithSameProject,
    },
    holds,
  );
  if (!hit) return null;

  return {
    teamId: team.id,
    teamCode: team.code,
    teamName: team.name,
    conflictingProjectCode: hit.projectCode,
    conflictingProjectId: hit.projectId,
    conflictingAssignmentId: hit.assignmentId,
    plannerLabel: hit.plannerLabel,
    startDate: hit.startDate,
    endDate: hit.endDate,
    kind: hit.kind,
  };
}

export async function assertTeamCapacityFree(
  client: DbClient,
  params: {
    teamId: string;
    projectId: string;
    projectCode: string;
    startDate: Date;
    endDate: Date;
    userId?: string;
    userLabel?: string;
    excludeAssignmentId?: string;
    excludeReturnVisitId?: string;
    excludeAvailabilityId?: string;
    collideWithSameProject?: boolean;
  },
): Promise<void> {
  const conflict = await findTeamCapacityConflict(client, params);
  if (!conflict) return;

  if (params.userId && params.userLabel) {
    try {
      await recordAudit(client, {
        userId: params.userId,
        userLabel: params.userLabel,
        action: "PLANNING_CONFLICT_DETECTED",
        entity: "Team",
        entityId: conflict.teamId,
        entityLabel: conflict.teamCode,
        summary: `Conflitto capacita' ${params.projectCode} vs ${conflict.conflictingProjectCode} su ${conflict.teamCode}`,
        details: {
          requestedProjectId: params.projectId,
          requestedProjectCode: params.projectCode,
          requestedStart: params.startDate.toISOString(),
          requestedEnd: params.endDate.toISOString(),
          conflictingProjectId: conflict.conflictingProjectId,
          conflictingProjectCode: conflict.conflictingProjectCode,
          kind: conflict.kind,
        },
        status: "NEGATO",
      });
    } catch {
      // audit best-effort: non mascherare il conflitto
    }
  }

  throw new PlanningCapacityConflictError(conflict);
}

/** Serializza le scritture di capacita' nel processo Node (single-server). */
let capacityLock: Promise<void> = Promise.resolve();

export function withPlanningCapacityLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = capacityLock.then(fn, fn);
  capacityLock = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/** Invariante: nessuna coppia NON autorizzata di hold HARD si sovrappone. */
export function assertNoOverlappingHolds(holds: CapacityHold[]): void {
  for (let i = 0; i < holds.length; i += 1) {
    for (let j = i + 1; j < holds.length; j += 1) {
      const a = holds[i]!;
      const b = holds[j]!;
      if (a.projectId === b.projectId) continue;
      if (
        a.overlapGroupId &&
        b.overlapGroupId &&
        a.overlapGroupId === b.overlapGroupId
      ) {
        continue;
      }
      if (rangesOverlap(a.startDate, a.endDate, b.startDate, b.endDate)) {
        throw new Error(
          `Overlap ${a.projectCode} ↔ ${b.projectCode} (${formatDay(a.startDate)}-${formatDay(a.endDate)} / ${formatDay(b.startDate)}-${formatDay(b.endDate)})`,
        );
      }
    }
  }
}

export function canAuthorizeAssignmentOverlap(
  kind: CapacityConflict["kind"] | undefined,
): boolean {
  return kind === "ASSEGNAZIONE";
}
