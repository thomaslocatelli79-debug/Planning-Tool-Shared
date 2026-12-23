/**
 * Audit log delle operazioni critiche.
 * Non registra mai password, hash o contenuti sensibili.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export type AuditClient = Prisma.TransactionClient | typeof prisma;

export type AuditEntry = {
  userId?: string | null;
  userLabel: string;
  action: string;
  entity: string;
  entityId?: string | null;
  entityLabel?: string | null;
  summary: string;
  details?: Record<string, unknown> | null;
  ip?: string | null;
  status?: "OK" | "NEGATO" | "ERRORE";
};

const SENSITIVE_KEYS = ["password", "passwordhash", "token", "secret", "hash"];

function sanitizeDetails(details?: Record<string, unknown> | null): string | null {
  if (!details) return null;
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(details)) {
    if (SENSITIVE_KEYS.some((needle) => key.toLowerCase().includes(needle))) {
      safe[key] = "[omesso]";
    } else if (value instanceof Date) {
      safe[key] = value.toISOString();
    } else {
      safe[key] = value;
    }
  }
  try {
    return JSON.stringify(safe);
  } catch {
    return null;
  }
}

export async function recordAudit(
  client: AuditClient,
  entry: AuditEntry,
): Promise<void> {
  await client.auditLog.create({
    data: {
      userId: entry.userId ?? null,
      userLabel: entry.userLabel,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      entityLabel: entry.entityLabel ?? null,
      summary: entry.summary,
      details: sanitizeDetails(entry.details),
      ip: entry.ip ?? null,
      status: entry.status ?? "OK",
    },
  });
}
