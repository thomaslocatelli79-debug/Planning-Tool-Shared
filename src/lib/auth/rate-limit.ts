/**
 * Rate limit del login basato su database (funziona anche dopo un riavvio).
 * Blocco temporaneo per identificativo utente e per indirizzo IP.
 */
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";

export type RateLimitResult =
  | { blocked: false }
  | { blocked: true; retryAfterMinutes: number };

export async function checkLoginRateLimit(
  identifier: string,
  ip: string | null,
): Promise<RateLimitResult> {
  const windowStart = new Date(Date.now() - env.loginLockMinutes * 60_000);

  const [byIdentifier, byIp] = await Promise.all([
    prisma.loginAttempt.count({
      where: {
        identifier: identifier.toLowerCase(),
        success: false,
        createdAt: { gte: windowStart },
      },
    }),
    ip
      ? prisma.loginAttempt.count({
          where: { ip, success: false, createdAt: { gte: windowStart } },
        })
      : Promise.resolve(0),
  ]);

  // Sull'IP la soglia e' piu' alta: piu' persone possono usare lo stesso PC.
  if (
    byIdentifier >= env.loginMaxAttempts ||
    byIp >= env.loginMaxAttempts * 4
  ) {
    return { blocked: true, retryAfterMinutes: env.loginLockMinutes };
  }
  return { blocked: false };
}

export async function recordLoginAttempt(params: {
  identifier: string;
  ip: string | null;
  success: boolean;
  reason?: string;
}): Promise<void> {
  await prisma.loginAttempt.create({
    data: {
      identifier: params.identifier.toLowerCase(),
      ip: params.ip,
      success: params.success,
      reason: params.reason ?? null,
    },
  });

  if (params.success) {
    await prisma.loginAttempt.deleteMany({
      where: { identifier: params.identifier.toLowerCase(), success: false },
    });
  }

  // Pulizia dello storico piu' vecchio di 7 giorni.
  await prisma.loginAttempt
    .deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 7 * 86_400_000) } } })
    .catch(() => undefined);
}
