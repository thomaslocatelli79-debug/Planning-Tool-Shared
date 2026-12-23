/**
 * Salute sistema — solo Admin.
 * Controlli leggeri: disco, DB, backup, cookie HTTPS.
 */
import { access, constants, mkdir, rm, stat, statfs, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import {
  formatBytes,
  resolveBackupDir,
  resolveDatabasePath,
} from "@/lib/services/backup";

export type HealthTone = "verde" | "arancio" | "rosso";

export type HealthItem = {
  code: string;
  label: string;
  tone: HealthTone;
  detail: string;
};

export type SystemHealthReport = {
  overall: HealthTone;
  items: HealthItem[];
  lastLocalBackupAt: Date | null;
  lastSecondaryBackupAt: Date | null;
  secondaryConfigured: boolean;
  httpsCookieWarning: boolean;
};

function worst(a: HealthTone, b: HealthTone): HealthTone {
  const rank = { verde: 0, arancio: 1, rosso: 2 } as const;
  return rank[a] >= rank[b] ? a : b;
}

async function freeDiskBytes(targetPath: string): Promise<number | null> {
  try {
    const info = await statfs(targetPath);
    return Number(info.bfree) * Number(info.bsize);
  } catch {
    return null;
  }
}

export async function loadSystemHealth(): Promise<SystemHealthReport> {
  const items: HealthItem[] = [];
  const dbPath = resolveDatabasePath();
  const backupDir = resolveBackupDir();
  const secondaryConfigured = Boolean(env.backupSecondaryPath);

  // Database accessibility
  try {
    await prisma.$queryRaw`SELECT 1`;
    if (!existsSync(dbPath)) {
      items.push({
        code: "DB_FILE",
        label: "Database file",
        tone: "rosso",
        detail: "Database file was not found on disk.",
      });
    } else {
      const info = await stat(dbPath);
      items.push({
        code: "DB",
        label: "Database",
        tone: "verde",
        detail: `Accessible (${formatBytes(info.size)}).`,
      });
    }
  } catch (error) {
    items.push({
      code: "DB",
      label: "Database",
      tone: "rosso",
      detail:
        error instanceof Error
          ? `Not accessible: ${error.message}`
          : "Not accessible.",
    });
  }

  // Backup directory writable
  try {
    await mkdir(backupDir, { recursive: true });
    await access(backupDir, constants.W_OK);
    const probe = path.join(backupDir, ".health-write-probe");
    await writeFile(probe, "ok");
    await rm(probe, { force: true });
    items.push({
      code: "BACKUP_DIR",
      label: "Backup folder",
      tone: "verde",
      detail: "Writable.",
    });
  } catch {
    items.push({
      code: "BACKUP_DIR",
      label: "Backup folder",
      tone: "rosso",
      detail: "Not writable.",
    });
  }

  // Disk space
  const free = await freeDiskBytes(path.dirname(dbPath));
  if (free == null) {
    items.push({
      code: "DISK",
      label: "Disk space",
      tone: "arancio",
      detail: "Free space could not be determined.",
    });
  } else {
    const freeGb = free / (1024 * 1024 * 1024);
    if (freeGb < env.diskCriticalGb) {
      items.push({
        code: "DISK",
        label: "Disk space",
        tone: "rosso",
        detail: `Critical: ${freeGb.toFixed(1)} GB free (threshold ${env.diskCriticalGb} GB).`,
      });
    } else if (freeGb < env.diskWarnGb) {
      items.push({
        code: "DISK",
        label: "Disk space",
        tone: "arancio",
        detail: `Attention: ${freeGb.toFixed(1)} GB free (threshold ${env.diskWarnGb} GB).`,
      });
    } else {
      items.push({
        code: "DISK",
        label: "Disk space",
        tone: "verde",
        detail: `${freeGb.toFixed(1)} GB free.`,
      });
    }
  }

  const lastLocal = await prisma.backupRecord.findFirst({
    where: { status: "COMPLETATO" },
    orderBy: { createdAt: "desc" },
  });
  const lastSecondary = await prisma.backupRecord.findFirst({
    where: { secondaryStatus: "OK" },
    orderBy: { secondaryCopiedAt: "desc" },
  });
  const lastSecondaryFail = await prisma.backupRecord.findFirst({
    where: { secondaryStatus: "FAILED" },
    orderBy: { createdAt: "desc" },
  });

  if (!lastLocal) {
    items.push({
      code: "BACKUP_AGE",
      label: "Local backup",
      tone: "arancio",
      detail: "No successful local backup is recorded.",
    });
  } else {
    const ageDays =
      (Date.now() - lastLocal.createdAt.getTime()) / (1000 * 60 * 60 * 24);
    if (ageDays > env.backupMaxAgeDays) {
      items.push({
        code: "BACKUP_AGE",
        label: "Local backup",
        tone: "arancio",
        detail: `Latest backup ${ageDays.toFixed(1)} days ago (threshold ${env.backupMaxAgeDays} d).`,
      });
    } else {
      items.push({
        code: "BACKUP_AGE",
        label: "Local backup",
        tone: "verde",
        detail: `Latest backup OK (${ageDays.toFixed(1)} days ago).`,
      });
    }
  }

  if (secondaryConfigured) {
    if (
      lastSecondaryFail &&
      (!lastSecondary ||
        (lastSecondaryFail.createdAt > (lastSecondary.secondaryCopiedAt ?? lastSecondary.createdAt)))
    ) {
      items.push({
        code: "BACKUP_SECONDARY",
        label: "Secondary backup",
        tone: "arancio",
        detail: `Latest secondary copy failed: ${lastSecondaryFail.secondaryError ?? "error"}.`,
      });
    } else if (!lastSecondary) {
      items.push({
        code: "BACKUP_SECONDARY",
        label: "Secondary backup",
        tone: "arancio",
        detail: "Configured, but no secondary copy has succeeded yet.",
      });
    } else {
      items.push({
        code: "BACKUP_SECONDARY",
        label: "Secondary backup",
        tone: "verde",
        detail: "Latest secondary copy OK.",
      });
    }
  } else {
    items.push({
      code: "BACKUP_SECONDARY",
      label: "Secondary backup",
      tone: "verde",
      detail: "Not configured (optional).",
    });
  }

  const httpsCookieWarning = env.httpsCookieMismatch;
  if (httpsCookieWarning) {
    items.push({
      code: "COOKIE_SECURE",
      label: "Cookie Secure",
      tone: "arancio",
      detail:
        "APP_BASE_URL is HTTPS but COOKIE_SECURE=false. Set COOKIE_SECURE=true behind HTTPS.",
    });
  } else {
    items.push({
      code: "COOKIE_SECURE",
      label: "Cookie Secure",
      tone: "verde",
      detail: env.cookieSecure
        ? "COOKIE_SECURE=true (HTTPS)."
        : "COOKIE_SECURE=false (trusted LAN HTTP).",
    });
  }

  let overall: HealthTone = "verde";
  for (const item of items) {
    overall = worst(overall, item.tone);
  }

  return {
    overall,
    items,
    lastLocalBackupAt: lastLocal?.createdAt ?? null,
    lastSecondaryBackupAt: lastSecondary?.secondaryCopiedAt ?? null,
    secondaryConfigured,
    httpsCookieWarning,
  };
}
