/**
 * Sessioni locali persistenti su database.
 *
 * Nel cookie viaggia solo un token casuale; sul database e' salvato il suo
 * hash SHA-256 combinato con SESSION_SECRET. Un eventuale accesso in lettura
 * al database non permette quindi di riutilizzare le sessioni attive.
 */
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { settings } from "@/lib/services/settings";

export const SESSION_COOKIE = "planner_session";

function hashToken(token: string): string {
  return createHash("sha256").update(`${token}.${env.sessionSecret}`).digest("hex");
}

export async function createSession(params: {
  userId: string;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const minutes = await settings.sessionMinutes();
  const expiresAt = new Date(Date.now() + minutes * 60_000);

  await prisma.session.create({
    data: {
      tokenHash: hashToken(token),
      userId: params.userId,
      expiresAt,
      ip: params.ip ?? null,
      userAgent: params.userAgent?.slice(0, 250) ?? null,
    },
  });

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.cookieSecure,
    path: "/",
    expires: expiresAt,
  });
}

export type SessionUser = {
  id: string;
  email: string;
  username: string;
  fullName: string;
  role: string;
  supplierId: string | null;
  supplierName: string | null;
  mustChangePassword: boolean;
  sessionId: string;
};

export async function readSession(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: { supplier: true } } },
  });

  if (!session || session.revokedAt) return null;
  if (session.expiresAt.getTime() < Date.now()) return null;
  if (!session.user.isActive || session.user.deletedAt) return null;

  // Prolungamento leggero: aggiorna al massimo una volta ogni 5 minuti.
  if (Date.now() - session.lastSeenAt.getTime() > 5 * 60_000) {
    const minutes = await settings.sessionMinutes();
    await prisma.session.update({
      where: { id: session.id },
      data: {
        lastSeenAt: new Date(),
        expiresAt: new Date(Date.now() + minutes * 60_000),
      },
    });
  }

  return {
    id: session.user.id,
    email: session.user.email,
    username: session.user.username,
    fullName: session.user.fullName,
    role: session.user.role,
    supplierId: session.user.supplierId,
    supplierName: session.user.supplier?.name ?? null,
    mustChangePassword: session.user.mustChangePassword,
    sessionId: session.id,
  };
}

export async function destroyCurrentSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session
      .updateMany({
        where: { tokenHash: hashToken(token), revokedAt: null },
        data: { revokedAt: new Date() },
      })
      .catch(() => undefined);
  }
  store.delete(SESSION_COOKIE);
}

/** Revoca tutte le sessioni di un utente (cambio password, blocco account). */
export async function revokeUserSessions(userId: string): Promise<void> {
  await prisma.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Pulizia delle sessioni scadute, richiamata dal login. */
export async function purgeExpiredSessions(): Promise<void> {
  await prisma.session
    .deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 86_400_000) } } })
    .catch(() => undefined);
}
