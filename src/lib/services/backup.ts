/**
 * Backup e ripristino del database SQLite.
 *
 * Prima della copia viene eseguito un checkpoint WAL, cosi' il file .db
 * contiene tutte le transazioni confermate e la copia risulta consistente.
 * Copia secondaria opzionale via BACKUP_SECONDARY_PATH (NAS / secondo disco).
 */
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { format } from "date-fns";
import { prisma, reapplySqlitePragmas } from "@/lib/db";
import { env } from "@/lib/env";
import { AppError, NotFoundError } from "@/lib/errors";
import { resolveDesktopPaths } from "@/lib/domain/desktop-runtime";
import { resolveSqliteDatabasePath } from "@/lib/sqlite-url";

export function resolveDatabasePath(): string {
  return resolveSqliteDatabasePath(env.databaseUrl);
}

export function resolveBackupDir(): string {
  return resolveDesktopPaths(process.env, process.cwd()).backupDir;
}

async function checkpointWal(): Promise<void> {
  try {
    const rows = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      "PRAGMA wal_checkpoint(TRUNCATE);",
    );
    const row = rows[0] ?? {};
    const busyRaw = row.busy ?? Object.values(row)[0];
    const busy =
      typeof busyRaw === "bigint"
        ? Number(busyRaw)
        : Number(busyRaw ?? 0);
    if (Number.isFinite(busy) && busy !== 0) {
      throw new AppError(
        "WAL checkpoint is busy: the backup was stopped to avoid an inconsistent copy. Try again in a few seconds.",
      );
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(
      `WAL checkpoint failed: the backup was stopped. ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

export async function sha256File(filePath: string): Promise<string> {
  const buf = await readFile(filePath);
  return createHash("sha256").update(buf).digest("hex");
}

export type SecondaryBackupResult =
  | {
      status: "OK";
      secondaryPath: string;
      sha256: string;
      copiedAt: Date;
    }
  | {
      status: "FAILED";
      secondaryPath: string;
      error: string;
    }
  | {
      status: "SKIPPED";
      reason: string;
    };

/** Copia opzionale verso destinazione secondaria; non fallisce il backup locale. */
export async function copyBackupToSecondary(
  localPath: string,
  fileName: string,
  expectedSha256: string,
): Promise<SecondaryBackupResult> {
  const secondaryRoot = env.backupSecondaryPath;
  if (!secondaryRoot) {
    return { status: "SKIPPED", reason: "BACKUP_SECONDARY_PATH non configurato" };
  }

  try {
    await mkdir(secondaryRoot, { recursive: true });
    const dest = path.join(secondaryRoot, fileName);
    await copyFile(localPath, dest);
    const destHash = await sha256File(dest);
    if (destHash !== expectedSha256) {
      await rm(dest, { force: true }).catch(() => undefined);
      return {
        status: "FAILED",
        secondaryPath: dest,
        error: "SHA256 destinazione secondaria non coincide con il backup locale.",
      };
    }
    const stamp = new Date();
    const logLine = `${stamp.toISOString()} SECONDARY_OK file=${dest} sha256=${destHash}\n`;
    await writeFile(path.join(secondaryRoot, "backup-secondary.log"), logLine, {
      flag: "a",
    }).catch(() => undefined);
    return {
      status: "OK",
      secondaryPath: dest,
      sha256: destHash,
      copiedAt: stamp,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Copia secondaria non riuscita";
    console.warn("[backup] Copia secondaria non riuscita:", message);
    return {
      status: "FAILED",
      secondaryPath: secondaryRoot,
      error: message.slice(0, 300),
    };
  }
}

export type BackupResult = {
  fileName: string;
  filePath: string;
  sizeBytes: number;
  sha256: string;
  secondary: SecondaryBackupResult;
};

export async function createBackupFile(): Promise<BackupResult> {
  const source = resolveDatabasePath();
  if (!existsSync(/* turbopackIgnore: true */ source)) {
    throw new AppError("The database file was not found.");
  }

  const dir = resolveBackupDir();
  await mkdir(dir, { recursive: true });
  await checkpointWal();

  const fileName = `planner-${format(new Date(), "yyyyMMdd-HHmmss")}.db`;
  const filePath = path.join(dir, fileName);
  await copyFile(source, filePath);
  const info = await stat(filePath);
  const hash = await sha256File(filePath);
  const secondary = await copyBackupToSecondary(filePath, fileName, hash);

  return {
    fileName,
    filePath,
    sizeBytes: info.size,
    sha256: hash,
    secondary,
  };
}

export async function pruneBackups(retention = env.backupRetention): Promise<number> {
  const records = await prisma.backupRecord.findMany({
    where: { status: "COMPLETATO" },
    orderBy: { createdAt: "desc" },
  });

  const toRemove = records.slice(Math.max(0, retention));
  for (const record of toRemove) {
    await rm(record.filePath, { force: true }).catch(() => undefined);
    await prisma.backupRecord.update({
      where: { id: record.id },
      data: { status: "RIMOSSO", note: "Rimosso automaticamente per rotazione." },
    });
  }
  return toRemove.length;
}

export async function restoreBackupFile(backupId: string): Promise<{
  safetyCopy: string;
  restoredFrom: string;
}> {
  const record = await prisma.backupRecord.findUnique({ where: { id: backupId } });
  if (!record) throw new NotFoundError("The selected backup does not exist.");
  if (!existsSync(record.filePath)) {
    throw new AppError(
      "The backup file is no longer in the backups folder.",
    );
  }

  const target = resolveDatabasePath();
  const dir = resolveBackupDir();
  await mkdir(dir, { recursive: true });

  await checkpointWal();
  const safetyName = `pre-ripristino-${format(new Date(), "yyyyMMdd-HHmmss")}.db`;
  const safetyCopy = path.join(dir, safetyName);
  await copyFile(target, safetyCopy);

  await prisma.$disconnect();

  await copyFile(record.filePath, target);
  await rm(`${target}-wal`, { force: true }).catch(() => undefined);
  await rm(`${target}-shm`, { force: true }).catch(() => undefined);

  await prisma.$connect();
  await reapplySqlitePragmas();

  return { safetyCopy, restoredFrom: record.filePath };
}

export async function listBackupFiles(): Promise<string[]> {
  const dir = resolveBackupDir();
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir);
  return entries.filter((entry) => entry.endsWith(".db")).sort().reverse();
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} byte`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
