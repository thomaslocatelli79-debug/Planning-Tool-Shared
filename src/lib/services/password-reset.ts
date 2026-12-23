/**
 * Recupero password: richieste utente + reset Admin + mail secondaria Admin.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  generateTemporaryPassword,
  hashPassword,
} from "@/lib/auth/password";
import { revokeUserSessions } from "@/lib/auth/session";
import { recordAudit } from "@/lib/services/audit";
import {
  EmailNotifier,
  InAppNotifier,
  isRecoveryMailboxConfigured,
} from "@/lib/services/password-recovery-notifier";
import { settings } from "@/lib/services/settings";
import { AppError, NotFoundError } from "@/lib/errors";

/** Messaggio generico (anti-enumerazione). */
export const GENERIC_RESET_MESSAGE =
  "If the account exists, the request has been recorded. For an administrator, the temporary password is sent to the configured secondary recovery mailbox; for other users, an administrator handles the request.";

type Tx = Prisma.TransactionClient;

export async function countPendingPasswordResets(): Promise<number> {
  return prisma.passwordResetRequest.count({
    where: { status: "PENDING" },
  });
}

/** Crea richiesta solo se l'utente esiste; risposta sempre generica. */
export async function requestPasswordReset(params: {
  identifier: string;
  ip?: string | null;
}): Promise<{ message: string }> {
  const identifier = params.identifier.trim().toLowerCase();
  if (!identifier) {
    return { message: GENERIC_RESET_MESSAGE };
  }

  // Rate limit: max 5 richieste per identifier in 15 minuti
  const since = new Date(Date.now() - 15 * 60_000);
  const recent = await prisma.passwordResetRequest.count({
    where: { identifier, requestedAt: { gte: since } },
  });
  if (recent >= 5) {
    return { message: GENERIC_RESET_MESSAGE };
  }

  const user = await prisma.user.findFirst({
    where: {
      deletedAt: null,
      isActive: true,
      OR: [{ email: identifier }, { username: identifier }],
    },
    select: { id: true, email: true, fullName: true, role: true },
  });

  if (!user) {
    // Nessuna informazione: non creare record (anti-enumerazione DB), messaggio uguale.
    return { message: GENERIC_RESET_MESSAGE };
  }

  const existingPending = await prisma.passwordResetRequest.findFirst({
    where: { userId: user.id, status: "PENDING" },
  });
  if (existingPending && user.role !== "ADMIN") {
    return { message: GENERIC_RESET_MESSAGE };
  }

  // Admin: reset automatico + invio alla casella secondaria di recupero.
  if (user.role === "ADMIN" && (await isRecoveryMailboxConfigured())) {
    const reset = await adminResetUserPassword({
      adminId: user.id,
      adminLabel: "ADMIN_RECOVERY_EMAIL",
      userId: user.id,
      requestId: existingPending?.id ?? null,
      auditAction: "ADMIN_RECOVERY_EMAIL_RESET",
    });

    if (!existingPending) {
      await prisma.passwordResetRequest.create({
        data: {
          identifier,
          userId: user.id,
          status: "COMPLETED",
          handledAt: new Date(),
          handledById: user.id,
          note: "Reset automatico via casella di recupero secondaria",
          ip: params.ip ?? null,
        },
      });
    }

    await new EmailNotifier().notifyAdminsOfResetRequest(
      prisma as unknown as Tx,
      {
        requestId: existingPending?.id ?? "auto",
        userFullName: reset.userFullName,
        userEmail: reset.userEmail,
        temporaryPassword: reset.temporaryPassword,
        isAdminAccount: true,
      },
    );

    return { message: GENERIC_RESET_MESSAGE };
  }

  await prisma.$transaction(async (tx) => {
    const created = await tx.passwordResetRequest.create({
      data: {
        identifier,
        userId: user.id,
        status: "PENDING",
        ip: params.ip ?? null,
      },
    });

    await recordAudit(tx, {
      userId: null,
      userLabel: "Sistema",
      action: "PASSWORD_RESET_REQUESTED",
      entity: "PasswordResetRequest",
      entityId: created.id,
      entityLabel: user.email,
      summary: `Richiesta reimpostazione password per ${user.email}`,
      ip: params.ip ?? null,
    });

    const payload = {
      requestId: created.id,
      userFullName: user.fullName,
      userEmail: user.email,
      link: "/utenti#password-requests",
      isAdminAccount: false,
    };
    await new InAppNotifier().notifyAdminsOfResetRequest(tx, payload);
    if (await isRecoveryMailboxConfigured()) {
      await new EmailNotifier().notifyAdminsOfResetRequest(tx, payload);
    }
  });

  return { message: GENERIC_RESET_MESSAGE };
}

export type AdminResetResult = {
  temporaryPassword: string;
  userFullName: string;
  userEmail: string;
};

/** Reset password da Admin: hash, unlock, sessioni invalidate, audit. */
export async function adminResetUserPassword(params: {
  adminId: string;
  adminLabel: string;
  userId: string;
  requestId?: string | null;
  auditAction?: string;
}): Promise<AdminResetResult> {
  const target = await prisma.user.findFirst({
    where: { id: params.userId, deletedAt: null },
  });
  if (!target) throw new NotFoundError("The user no longer exists.");

  const length = await settings.temporaryPasswordLength();
  const temporaryPassword = generateTemporaryPassword(length);
  const passwordHash = await hashPassword(temporaryPassword);
  const auditAction = params.auditAction ?? "PASSWORD_RESET_BY_ADMIN";

  await prisma.$transaction(async (tx: Tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: {
        passwordHash,
        mustChangePassword: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
        passwordUpdatedAt: new Date(),
        isActive: true,
        status: "ATTIVO",
      },
    });

    if (params.requestId) {
      const req = await tx.passwordResetRequest.findFirst({
        where: { id: params.requestId, status: "PENDING" },
      });
      if (!req) throw new AppError("The request is no longer pending.");
      await tx.passwordResetRequest.update({
        where: { id: req.id },
        data: {
          status: "COMPLETED",
          handledAt: new Date(),
          handledById: params.adminId,
        },
      });
    } else {
      await tx.passwordResetRequest.updateMany({
        where: { userId: target.id, status: "PENDING" },
        data: {
          status: "COMPLETED",
          handledAt: new Date(),
          handledById: params.adminId,
        },
      });
    }

    await recordAudit(tx, {
      userId: params.adminId,
      userLabel: params.adminLabel,
      action: auditAction,
      entity: "User",
      entityId: target.id,
      entityLabel: target.email,
      summary: `Password temporanea generata per ${target.email}`,
    });

    await recordAudit(tx, {
      userId: params.adminId,
      userLabel: params.adminLabel,
      action: "ACCOUNT_UNLOCKED",
      entity: "User",
      entityId: target.id,
      entityLabel: target.email,
      summary: `Account sbloccato e contatore tentativi azzerato`,
    });

    await recordAudit(tx, {
      userId: params.adminId,
      userLabel: params.adminLabel,
      action: "SESSIONS_INVALIDATED",
      entity: "User",
      entityId: target.id,
      entityLabel: target.email,
      summary: `Sessioni invalidate dopo reset password`,
    });
  });

  await revokeUserSessions(target.id);

  return {
    temporaryPassword,
    userFullName: target.fullName,
    userEmail: target.email,
  };
}

/**
 * Reset di emergenza Admin da script locale sul PC server.
 * Non richiede sessione UI; aggiorna solo l'account indicato.
 */
export async function emergencyResetAdminPassword(params: {
  adminUserId: string;
}): Promise<AdminResetResult> {
  const target = await prisma.user.findFirst({
    where: {
      id: params.adminUserId,
      deletedAt: null,
      role: "ADMIN",
      isActive: true,
    },
  });
  if (!target) {
    throw new NotFoundError("No active Admin account was found.");
  }

  return adminResetUserPassword({
    adminId: target.id,
    adminLabel: "EMERGENCY_LOCAL_SCRIPT",
    userId: target.id,
    auditAction: "ADMIN_EMERGENCY_RESET",
  });
}

export async function listActiveAdminsForEmergency(): Promise<
  Array<{
    id: string;
    email: string;
    username: string;
    fullName: string;
    lastLoginAt: Date | null;
    mustChangePassword: boolean;
    lockedUntil: Date | null;
  }>
> {
  return prisma.user.findMany({
    where: { role: "ADMIN", deletedAt: null, isActive: true },
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      lastLoginAt: true,
      mustChangePassword: true,
      lockedUntil: true,
    },
    orderBy: { fullName: "asc" },
  });
}

export async function cancelPasswordResetRequest(params: {
  adminId: string;
  adminLabel: string;
  requestId: string;
}): Promise<void> {
  const req = await prisma.passwordResetRequest.findFirst({
    where: { id: params.requestId, status: "PENDING" },
  });
  if (!req) throw new NotFoundError("Request not found.");

  await prisma.$transaction(async (tx) => {
    await tx.passwordResetRequest.update({
      where: { id: req.id },
      data: {
        status: "CANCELLED",
        handledAt: new Date(),
        handledById: params.adminId,
      },
    });
    await recordAudit(tx, {
      userId: params.adminId,
      userLabel: params.adminLabel,
      action: "PASSWORD_RESET_CANCELLED",
      entity: "PasswordResetRequest",
      entityId: req.id,
      summary: `Richiesta password annullata (${req.identifier})`,
    });
  });
}
