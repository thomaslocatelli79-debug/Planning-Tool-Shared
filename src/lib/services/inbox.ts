/**
 * Inbox operativa "Da fare": aggrega azioni richieste per ruolo.
 */
import { addDays } from "date-fns";
import { prisma } from "@/lib/db";
import { isInstallerRole } from "@/lib/domain/enums";
import { projectScopeFilter, type ScopedUser } from "@/lib/domain/permissions";
import { toDay } from "@/lib/utils/dates";

export type InboxItem = {
  id: string;
  type: string;
  title: string;
  description: string;
  actionLabel: string;
  ownerLabel: string;
  dueAt: Date | null;
  priority: "BASSA" | "NORMALE" | "ALTA" | "CRITICA";
  href: string;
  projectCode?: string;
};

/** All keeps today's list. Mine keeps planner actions on this user's projects. */
export type InboxScope = "all" | "mine";

export function parseInboxScope(value: string | undefined): InboxScope {
  return value === "mine" ? "mine" : "all";
}

export async function loadOperationalInbox(
  user: ScopedUser,
  scope: InboxScope = "all",
): Promise<{
  items: InboxItem[];
  counts: Record<string, number>;
}> {
  const visibility = projectScopeFilter(user);
  const mine = scope === "mine";
  const today = toDay(new Date());
  const in14 = addDays(today, 14);
  const items: InboxItem[] = [];

  const projectFilter = {
    deletedAt: null as null,
    ...(visibility.supplierId ? { supplierId: visibility.supplierId } : {}),
    status: { notIn: ["ANNULLATA", "ARCHIVIATA", "COMPLETATA"] },
  };
  const ownedProject = mine ? { ...projectFilter, plannerId: user.id } : projectFilter;

  function remember(item: InboxItem, plannerId: string | null) {
    if (mine && (item.ownerLabel !== "Planner" || plannerId !== user.id)) return;
    items.push(item);
  }

  function whenAll<T>(query: Promise<T[]>): Promise<T[]> {
    return mine ? Promise.resolve([]) : query;
  }

  const [
    pendingProposals,
    counterProposals,
    needContact,
    incompleteReadiness,
    missingTeam,
    openIssues,
    returns,
    imminentNoGl,
    preplannings,
    conflictsProjects,
  ] = await Promise.all([
    prisma.planningProposal.findMany({
      where: {
        deletedAt: null,
        status: "IN_ATTESA",
        kind: "PROPOSTA",
        project: ownedProject,
      },
      include: {
        project: { select: { id: true, code: true, title: true, plannerId: true } },
      },
      take: 40,
      orderBy: { createdAt: "asc" },
    }),
    prisma.planningProposal.findMany({
      where: {
        deletedAt: null,
        status: "IN_ATTESA",
        kind: "CONTROPROPOSTA",
        project: ownedProject,
      },
      include: {
        project: { select: { id: true, code: true, title: true, plannerId: true } },
      },
      take: 40,
      orderBy: { createdAt: "asc" },
    }),
    isInstallerRole(user.role)
      ? Promise.resolve([])
      : prisma.project.findMany({
          where: {
            ...ownedProject,
            // SoT: customerCommunicationStatus (non solo flag legacy customerContacted)
            customerCommunicationStatus: "NON_CONTATTATO",
            OR: [{ isPreplanning: true }, { plannedStart: { not: null } }],
          },
          select: { id: true, code: true, title: true, plannedStart: true, plannerId: true },
          take: 30,
        }),
    whenAll(
      prisma.project.findMany({
        where: {
          ...projectFilter,
          // SoT scheda: simplifiedReadinessResult (non solo readinessStatus checklist)
          simplifiedReadinessResult: { in: ["TO_VERIFY", "BLOCKED"] },
          plannedStart: { not: null },
        },
        select: {
          id: true,
          code: true,
          title: true,
          readinessStatus: true,
          simplifiedReadinessResult: true,
          plannedStart: true,
          plannerId: true,
        },
        take: 30,
      }),
    ),
    prisma.project.findMany({
      where: {
        ...ownedProject,
        assignedTeamId: null,
        OR: [{ isPreplanning: true }, { planningStatus: { not: "NON_PIANIFICATA" } }],
      },
      select: { id: true, code: true, title: true, plannedStart: true, plannerId: true },
      take: 30,
    }),
    whenAll(
      prisma.issue.findMany({
        where: {
          deletedAt: null,
          status: { in: ["APERTO", "IN_GESTIONE"] },
          project: projectFilter,
        },
        include: {
          project: { select: { id: true, code: true } },
        },
        take: 40,
        orderBy: { createdAt: "asc" },
      }),
    ),
    prisma.returnVisit.findMany({
      where: {
        deletedAt: null,
        status: "DA_PIANIFICARE",
        ...(visibility.supplierId ? { supplierId: visibility.supplierId } : {}),
        ...(mine ? { project: { plannerId: user.id } } : {}),
      },
      include: {
        project: { select: { id: true, code: true, title: true, plannerId: true } },
      },
      take: 30,
    }),
    prisma.project.findMany({
      where: {
        ...ownedProject,
        greenLight: false,
        plannedStart: { gte: today, lte: in14 },
        planningStatus: { in: ["CONFERMATA", "IN_CORSO"] },
      },
      select: { id: true, code: true, title: true, plannedStart: true, plannerId: true },
      take: 30,
    }),
    prisma.preplanning.findMany({
      where: {
        deletedAt: null,
        status: { in: ["PREPLANNED", "DA_CONFERMARE"] },
        ...(visibility.supplierId ? { supplierId: visibility.supplierId } : {}),
        ...(mine ? { project: { plannerId: user.id } } : {}),
      },
      include: {
        project: { select: { id: true, code: true, title: true, plannerId: true } },
      },
      take: 30,
    }),
    whenAll(
      prisma.project.findMany({
        where: {
          ...projectFilter,
          blockingCount: { gt: 0 },
        },
        select: { id: true, code: true, title: true, plannerId: true },
        take: 20,
      }),
    ),
  ]);

  for (const p of pendingProposals) {
    // Installatore: solo consultazione (sola lettura + chat + richiesta modifica).
    if (isInstallerRole(user.role)) {
      remember(
        {
          id: `prop-${p.id}`,
          type: "CONSULTA",
          title: "Preplanning to review",
          description: `${p.project.code} — ${p.project.title}`,
          actionLabel: "Open",
          ownerLabel: "Installer",
          dueAt: p.startDate,
          priority: "NORMALE",
          href: `/planning?progetto=${p.project.id}`,
          projectCode: p.project.code,
        },
        p.project.plannerId,
      );
      continue;
    }
    remember(
      {
        id: `prop-${p.id}`,
        type: "PREPLANNING",
        title: "Active preplanning",
        description: `${p.project.code} — ${p.project.title}`,
        actionLabel: "Open",
        ownerLabel: "Planner",
        dueAt: p.startDate,
        priority: "ALTA",
        href: `/planning?progetto=${p.project.id}`,
        projectCode: p.project.code,
      },
      p.project.plannerId,
    );
  }

  for (const p of counterProposals) {
    if (isInstallerRole(user.role)) {
      remember(
        {
          id: `ctr-${p.id}`,
          type: "RICHIESTA_MODIFICA",
          title: "Change request sent",
          description: `${p.project.code} — waiting for the Planner`,
          actionLabel: "Open",
          ownerLabel: "Installer",
          dueAt: p.startDate,
          priority: "NORMALE",
          href: `/planning?progetto=${p.project.id}`,
          projectCode: p.project.code,
        },
        p.project.plannerId,
      );
      continue;
    }
    remember(
      {
        id: `ctr-${p.id}`,
        type: "RICHIESTA_MODIFICA",
        title: "Installer change requests",
        description: `${p.project.code} — ${p.project.title}`,
        actionLabel: "Review",
        ownerLabel: "Planner",
        dueAt: p.startDate,
        priority: "ALTA",
        href: `/planning?progetto=${p.project.id}`,
        projectCode: p.project.code,
      },
      p.project.plannerId,
    );
  }

  for (const p of needContact) {
    remember(
      {
        id: `ctc-${p.id}`,
        type: "CLIENTE",
        title: "Customer to contact",
        description: `${p.code} — ${p.title}`,
        actionLabel: "Record contact",
        ownerLabel: "Planner",
        dueAt: p.plannedStart,
        priority: "ALTA",
        href: `/planning?progetto=${p.id}`,
        projectCode: p.code,
      },
      p.plannerId,
    );
  }

  for (const p of incompleteReadiness) {
    const blocked = p.simplifiedReadinessResult === "BLOCKED";
    remember(
      {
        id: `rdy-${p.id}`,
        type: "READINESS",
        title: "Readiness incomplete",
        description: `${p.code} — ${p.readinessStatus}`,
        actionLabel: "Update",
        ownerLabel: "Shared",
        dueAt: p.plannedStart,
        priority: blocked || p.readinessStatus === "BLOCCATA" ? "CRITICA" : "NORMALE",
        href: `/planning?progetto=${p.id}`,
        projectCode: p.code,
      },
      p.plannerId,
    );
  }

  for (const p of missingTeam) {
    remember(
      {
        id: `team-${p.id}`,
        type: "SQUADRA",
        title: "Crew missing",
        description: `${p.code} — ${p.title}`,
        actionLabel: "Assign",
        ownerLabel: isInstallerRole(user.role) ? "Installer" : "Planner",
        dueAt: p.plannedStart,
        priority: "ALTA",
        href: `/planning?progetto=${p.id}`,
        projectCode: p.code,
      },
      p.plannerId,
    );
  }

  for (const issue of openIssues) {
    remember(
      {
        id: `iss-${issue.id}`,
        type: "PROBLEMA",
        title: "Open issue",
        description: `${issue.project.code} — ${issue.description.slice(0, 80)}`,
        actionLabel: "Manage",
        ownerLabel: issue.ownerName ?? "Owner",
        dueAt: issue.dueDate,
        priority: (issue.severity as InboxItem["priority"]) || "NORMALE",
        href: `/planning?progetto=${issue.project.id}`,
        projectCode: issue.project.code,
      },
      null,
    );
  }

  for (const r of returns) {
    remember(
      {
        id: `ret-${r.id}`,
        type: "RITORNO",
        title: `Return visit to plan (${r.type})`,
        description: `${r.project.code} — ${r.reason}`,
        actionLabel: "Plan",
        ownerLabel: "Planner",
        dueAt: r.requestedDate,
        priority: (r.priority as InboxItem["priority"]) || "ALTA",
        href: `/planning?progetto=${r.project.id}`,
        projectCode: r.project.code,
      },
      r.project.plannerId,
    );
  }

  for (const p of imminentNoGl) {
    remember(
      {
        id: `gl-${p.id}`,
        type: "GREEN_LIGHT",
        title: "Imminent with incomplete requirements",
        description: `${p.code} — ${p.title}`,
        actionLabel: "Complete checklist",
        ownerLabel: "Planner",
        dueAt: p.plannedStart,
        priority: "CRITICA",
        href: `/planning?progetto=${p.id}`,
        projectCode: p.code,
      },
      p.plannerId,
    );
  }

  for (const p of preplannings) {
    remember(
      {
        id: `pre-${p.id}`,
        type: "PREPLANNING",
        title: "Preplanning to convert",
        description: `${p.project.code} — ${p.project.title}`,
        actionLabel: "Convert",
        ownerLabel: "Planner",
        dueAt: p.startDate,
        priority: "NORMALE",
        href: `/planning?progetto=${p.project.id}&pre=${p.id}`,
        projectCode: p.project.code,
      },
      p.project.plannerId,
    );
  }

  for (const p of conflictsProjects) {
    remember(
      {
        id: `blk-${p.id}`,
        type: "CONFLITTO",
        title: "Conflict to resolve",
        description: `${p.code} — ${p.title}`,
        actionLabel: "Open sheet",
        ownerLabel: "Operations",
        dueAt: null,
        priority: "CRITICA",
        href: `/planning?progetto=${p.id}`,
        projectCode: p.code,
      },
      p.plannerId,
    );
  }

  const priorityRank = { CRITICA: 0, ALTA: 1, NORMALE: 2, BASSA: 3 } as const;
  items.sort((a, b) => {
    const pr = priorityRank[a.priority] - priorityRank[b.priority];
    if (pr !== 0) return pr;
    const ad = a.dueAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const bd = b.dueAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
    return ad - bd;
  });

  const counts: Record<string, number> = {};
  for (const item of items) {
    counts[item.type] = (counts[item.type] ?? 0) + 1;
  }

  return { items, counts };
}
