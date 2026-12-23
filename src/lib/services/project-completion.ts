/**
 * Aggiorna lo stato Completata in modo lazy e deterministico.
 * Non viene chiamato dal filtro matrice (nessuna write in lettura lista).
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { recordAudit } from "@/lib/services/audit";
import { settings } from "@/lib/services/settings";
import {
  decideProjectCompletion,
  type PlannedEntityEnd,
} from "@/lib/domain/project-completion";

type Db = Prisma.TransactionClient | typeof prisma;

async function loadEntities(db: Db, projectId: string): Promise<PlannedEntityEnd[]> {
  const [assignments, preplannings, returns] = await Promise.all([
    db.planningAssignment.findMany({
      where: { projectId, deletedAt: null },
      select: { status: true, startDate: true, endDate: true },
    }),
    db.preplanning.findMany({
      where: { projectId, deletedAt: null },
      select: { status: true, startDate: true, endDate: true },
    }),
    db.returnVisit.findMany({
      where: { projectId, deletedAt: null },
      select: { status: true, type: true, plannedStart: true, plannedEnd: true, requestedDate: true },
    }),
  ]);

  const entities: PlannedEntityEnd[] = [
    ...assignments.map((row) => ({
      kind: "ASSIGNMENT" as const,
      status: row.status,
      startDate: row.startDate,
      endDate: row.endDate,
    })),
    ...preplannings.map((row) => ({
      kind: "PREPLANNING" as const,
      status: row.status,
      startDate: row.startDate,
      endDate: row.endDate,
    })),
    ...returns.map((row) => ({
      kind: row.type === "SNAG" ? ("SNAG" as const) : ("RETURN" as const),
      status: row.status,
      startDate: row.plannedStart ?? row.requestedDate,
      endDate: row.plannedEnd ?? row.plannedStart ?? row.requestedDate,
    })),
  ];
  return entities;
}

export async function syncProjectCompletion(
  projectId: string,
  db: Db = prisma,
  actor?: { userId: string; userLabel: string },
): Promise<"COMPLETE" | "REOPEN" | "NONE"> {
  const project = await db.project.findFirst({
    where: { id: projectId, deletedAt: null },
    select: {
      id: true,
      code: true,
      status: true,
      planningStatus: true,
      finalOutcome: true,
      actualEnd: true,
    },
  });
  if (!project) return "NONE";

  const delayHours = await settings.completionDelayHours();
  const entities = await loadEntities(db, project.id);
  const decision = decideProjectCompletion({
    projectStatus: project.status,
    entities,
    delayHours,
  });

  if (decision.action === "COMPLETE") {
    await db.project.update({
      where: { id: project.id },
      data: {
        status: "COMPLETATA",
        planningStatus: "COMPLETATA",
        actualEnd: new Date(),
      },
    });
    if (actor) {
      await recordAudit(db, {
        userId: actor.userId,
        userLabel: actor.userLabel,
        action: "COMMESSA_COMPLETATA_AUTO",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: `Completata automaticamente ${delayHours}h dopo la fine dell'ultimo intervento`,
      });
    }
    return "COMPLETE";
  }

  if (decision.action === "REOPEN") {
    await db.project.update({
      where: { id: project.id },
      data: {
        status: "CONFERMATA",
        planningStatus: "CONFERMATA",
      },
    });
    if (actor) {
      await recordAudit(db, {
        userId: actor.userId,
        userLabel: actor.userLabel,
        action: "COMMESSA_RIAPERTA_AUTO",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: "Riaperta: nuovo intervento attivo su commessa già completata",
      });
    }
    return "REOPEN";
  }

  if (await restoreCompletedProjectIfSafe(db, project, actor)) {
    return "COMPLETE";
  }

  return "NONE";
}

const ACTIVE_RETURN_STATUSES = ["DA_PIANIFICARE", "PIANIFICATO", "IN_CORSO"];
const ACTIVE_PREPLANNING_STATUSES = ["BOZZA_PREPLANNING", "PREPLANNED", "DA_CONFERMARE"];
const COMPLETION_AUDIT_ACTIONS = ["COMPLETAMENTO_ATTIVITA", "COMMESSA_COMPLETATA_AUTO"];

async function restoreCompletedProjectIfSafe(
  db: Db,
  project: {
    id: string;
    code: string;
    status: string;
    planningStatus: string;
    finalOutcome: string | null;
    actualEnd: Date | null;
  },
  actor?: { userId: string; userLabel: string },
): Promise<boolean> {
  if (project.status !== "CONFERMATA" || project.planningStatus !== "CONFERMATA") {
    return false;
  }
  if (!project.actualEnd) {
    return false;
  }

  const [activeAssignment, activePreplanning, activeReturn, completionAudit] = await Promise.all([
    db.planningAssignment.findFirst({
      where: { projectId: project.id, deletedAt: null, status: "ATTIVA" },
      select: { id: true },
    }),
    db.preplanning.findFirst({
      where: {
        projectId: project.id,
        deletedAt: null,
        status: { in: ACTIVE_PREPLANNING_STATUSES },
      },
      select: { id: true },
    }),
    db.returnVisit.findFirst({
      where: {
        projectId: project.id,
        deletedAt: null,
        status: { in: ACTIVE_RETURN_STATUSES },
      },
      select: { id: true },
    }),
    db.auditLog.findFirst({
      where: {
        entity: "Project",
        entityId: project.id,
        action: { in: COMPLETION_AUDIT_ACTIONS },
        status: "OK",
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, action: true },
    }),
  ]);

  if (activeAssignment || activePreplanning || activeReturn || !completionAudit) {
    return false;
  }
  if (!project.finalOutcome && completionAudit.action !== "COMMESSA_COMPLETATA_AUTO") {
    return false;
  }

  const reopenAudit = await db.auditLog.findFirst({
    where: {
      entity: "Project",
      entityId: project.id,
      action: "COMMESSA_RIAPERTA_AUTO",
      status: "OK",
      createdAt: { gte: completionAudit.createdAt },
    },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (!reopenAudit) return false;

  const manualChange = await db.auditLog.findFirst({
    where: {
      entity: "Project",
      entityId: project.id,
      action: "CAMBIO_STATO_COMMESSA",
      status: "OK",
      createdAt: { gt: completionAudit.createdAt },
    },
    select: { id: true },
  });
  if (manualChange) return false;

  await db.project.update({
    where: { id: project.id },
    data: {
      status: "COMPLETATA",
      planningStatus: "COMPLETATA",
      version: { increment: 1 },
    },
  });
  if (actor) {
    await recordAudit(db, {
      userId: actor.userId,
      userLabel: actor.userLabel,
      action: "COMMESSA_RIPRISTINATA_AUTO",
      entity: "Project",
      entityId: project.id,
      entityLabel: project.code,
      summary: "Ripristinata completata: nessun intervento attivo dopo la riapertura",
    });
  }
  return true;
}
