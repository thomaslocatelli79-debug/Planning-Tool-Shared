/**
 * Notifiche interne all'applicazione: nessuna dipendenza da e-mail o servizi
 * esterni. Il campo emailQueued predispone un futuro invio e-mail senza
 * renderlo necessario.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { NotificationType, Role } from "@/lib/domain/enums";
import { isInstallerRole } from "@/lib/domain/enums";

export type NotificationClient = Prisma.TransactionClient | typeof prisma;

export type NotificationPayload = {
  type: NotificationType;
  title: string;
  body?: string | null;
  severity?: "INFORMAZIONE" | "AVVISO" | "BLOCCO";
  category?: string;
  priority?: string;
  dueAt?: Date | null;
  projectId?: string | null;
  issueId?: string | null;
  link?: string | null;
};

export async function notifyUsers(
  client: NotificationClient,
  userIds: string[],
  payload: NotificationPayload,
): Promise<void> {
  const unique = [...new Set(userIds)].filter(Boolean);
  if (unique.length === 0) return;

  await client.notification.createMany({
    data: unique.map((userId) => ({
      userId,
      type: payload.type,
      title: payload.title,
      body: payload.body ?? null,
      severity: payload.severity ?? "INFORMAZIONE",
      category: payload.category ?? "INFORMAZIONE",
      priority: payload.priority ?? "NORMALE",
      dueAt: payload.dueAt ?? null,
      projectId: payload.projectId ?? null,
      issueId: payload.issueId ?? null,
      link: payload.link ?? null,
    })),
  });
}

/**
 * Notifica tutti gli utenti attivi con i ruoli indicati.
 * Per i ruoli Installatore si limita al fornitore indicato.
 */
export async function notifyRoles(
  client: NotificationClient,
  params: {
    roles: Role[];
    supplierId?: string | null;
    excludeUserId?: string | null;
    payload: NotificationPayload;
  },
): Promise<void> {
  const expandedRoles = new Set<Role>(params.roles);
  if (params.roles.includes("INSTALLATORE")) {
    expandedRoles.add("INSTALLATORE_ADMIN");
    expandedRoles.add("INSTALLATORE_USER");
  }

  const users = await client.user.findMany({
    where: {
      role: { in: [...expandedRoles] },
      isActive: true,
      deletedAt: null,
    },
    select: { id: true, role: true, supplierId: true },
  });

  const targets = users
    .filter((user) => {
      if (!isInstallerRole(user.role)) return true;
      if (!params.supplierId) return false;
      return user.supplierId === params.supplierId;
    })
    .filter((user) => user.id !== params.excludeUserId)
    .map((user) => user.id);

  await notifyUsers(client, targets, params.payload);
}

/** Utenti dell'Azienda coinvolti nella gestione di una commessa. */
export async function notifyCompanySide(
  client: NotificationClient,
  params: {
    plannerId?: string | null;
    excludeUserId?: string | null;
    payload: NotificationPayload;
  },
): Promise<void> {
  await notifyRoles(client, {
    roles: ["OPERATIONS_MANAGER", "ADMIN"],
    excludeUserId: params.excludeUserId,
    payload: params.payload,
  });
  if (params.plannerId && params.plannerId !== params.excludeUserId) {
    await notifyUsers(client, [params.plannerId], params.payload);
  }
}

export async function countUnread(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, isRead: false } });
}
