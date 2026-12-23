/**
 * Client Prisma condiviso.
 *
 * In sviluppo il client viene memorizzato su globalThis per evitare che
 * l'hot reload apra decine di connessioni. All'avvio viene attivata la
 * modalita' WAL di SQLite, che consente letture concorrenti durante le
 * scritture: e' la configurazione adatta a piu' utenti sulla stessa rete.
 */
import { PrismaClient } from "@prisma/client";
import { applyResolvedSqliteDatabaseUrl } from "@/lib/sqlite-url";

applyResolvedSqliteDatabaseUrl();

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  sqlitePragmasReady?: Promise<void>;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["warn", "error"]
        : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/** Applica pragma SQLite essenziali (WAL, busy_timeout, FK). */
export async function applySqlitePragmas(): Promise<void> {
  // journal_mode restituisce una riga: va usato queryRaw, non executeRaw.
  await prisma.$queryRawUnsafe("PRAGMA journal_mode = WAL;");
  // ~8 utenti concorrenti (4 planner + ops + installatori): 10s attesa lock.
  await prisma.$queryRawUnsafe("PRAGMA busy_timeout = 10000;");
  await prisma.$queryRawUnsafe("PRAGMA foreign_keys = ON;");
  await prisma.$queryRawUnsafe("PRAGMA synchronous = NORMAL;");
}

/**
 * Attiva WAL e un timeout di attesa sui lock. Eseguito una sola volta per
 * processo; dopo restore/reconnect usare reapplySqlitePragmas().
 */
export const sqlitePragmasReady: Promise<void> =
  globalForPrisma.sqlitePragmasReady ??
  (async () => {
    try {
      await applySqlitePragmas();
    } catch (error) {
      console.warn(
        "[database] Impossibile impostare le pragma SQLite:",
        error instanceof Error ? error.message : error,
      );
    }
  })();

globalForPrisma.sqlitePragmasReady = sqlitePragmasReady;

/** Da chiamare nelle pagine/azioni prima delle query, e' idempotente. */
export async function ensureDatabaseReady(): Promise<void> {
  await sqlitePragmasReady;
}

/** Dopo disconnect/reconnect (es. restore in-app) ripristina busy_timeout e FK. */
export async function reapplySqlitePragmas(): Promise<void> {
  await applySqlitePragmas();
  globalForPrisma.sqlitePragmasReady = Promise.resolve();
}
