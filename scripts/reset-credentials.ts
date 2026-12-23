/**
 * Reset accreditamento su un database sintetico: password degli account demo,
 * sblocco e bozza di recupero Admin.
 *
 * Uso: npx tsx scripts/reset-credentials.ts
 * Destinazioni ammesse: data/e2e.db, data/soak.db, oppure un file dentro la
 * cartella temporanea del sistema. Il database installato non viene modificato.
 * L'emergenza sull'installazione resta scripts/reset-admin-password.cmd.
 */
import {
  readFileSync,
  existsSync,
  writeFileSync,
  mkdirSync,
  statSync,
  realpathSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hashPassword } from "../src/lib/auth/password";
import { SETTING_DEFINITIONS, SETTING_KEYS } from "../src/lib/domain/settings";
import { sendAdminRecoveryPasswordEmail } from "../src/lib/services/mailer";

const SYNTHETIC_BASENAMES = new Set(["e2e.db", "soak.db"]);

const DEMO_USERS: Array<{
  email: string;
  username: string;
  fullName: string;
  password: string;
  role: string;
  needsSupplier?: boolean;
}> = [
  {
    email: "admin@local.test",
    username: "admin",
    fullName: "Amministratore",
    password: "AdminTemp2026!",
    role: "ADMIN",
  },
  {
    email: "operations@local.test",
    username: "operations",
    fullName: "Operations Manager",
    password: "Operations123!",
    role: "OPERATIONS_MANAGER",
  },
  {
    email: "planner@local.test",
    username: "planner",
    fullName: "Luca Bertani",
    password: "Planner123!",
    role: "PLANNER",
  },
  {
    email: "marta@local.test",
    username: "marta",
    fullName: "Marta Fabbri",
    password: "Planner123!",
    role: "PLANNER",
  },
  {
    email: "installatore@local.test",
    username: "installatore",
    fullName: "Giorgio Ferraro",
    password: "Installer123!",
    role: "INSTALLATORE",
    needsSupplier: true,
  },
  {
    email: "hs@local.test",
    username: "hs",
    fullName: "Utente H&S",
    password: "Hs123!",
    role: "HS_USER",
  },
  {
    email: "viewer@local.test",
    username: "viewer",
    fullName: "Utente Viewer",
    password: "Viewer123!",
    role: "VIEWER",
  },
];

export const RESET_REFUSED_MISSING =
  "DATABASE_URL assente o non riconosciuto. Nessuna modifica eseguita.";
export const RESET_REFUSED_AMBIGUOUS =
  "Destinazione del database ambigua. Nessuna modifica eseguita.";
export const RESET_REFUSED_OPERATIONAL =
  "Destinazione operativa o equivalente al database installato. Nessuna modifica eseguita.";
export const RESET_REFUSED_NOT_SYNTHETIC =
  "Destinazione non autorizzata. Il reset accetta solo data/e2e.db, data/soak.db o un file temporaneo isolato. Nessuna modifica eseguita.";
export const RESET_REFUSED_RECIPIENT =
  "Destinatario di recupero assente, non valido o ambiguo. Nessuna modifica eseguita.";

export type DatabaseDecision =
  | { ok: true; resolvedPath: string }
  | { ok: false; message: string };

export type ClassifyOptions = {
  schemaDir: string;
  tmpDir: string;
  operationalFile?: string;
  sameFile?: (candidate: string, operational: string) => boolean;
};

type SettingRow = { value: string } | null;

export type ResetDb = {
  appSetting: {
    findUnique: (args: { where: { key: string } }) => Promise<SettingRow>;
    upsert: (args: {
      where: { key: string };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    }) => Promise<unknown>;
  };
  supplier: {
    findFirst: (args: unknown) => Promise<{ id: string } | null>;
    create: (args: unknown) => Promise<{ id: string; code: string }>;
  };
  user: {
    findFirst: (args: unknown) => Promise<{ id: string; supplierId: string | null } | null>;
    create: (args: unknown) => Promise<unknown>;
    update: (args: unknown) => Promise<unknown>;
  };
  session: {
    updateMany: (args: unknown) => Promise<unknown>;
  };
  $transaction: <T>(fn: (tx: ResetDb) => Promise<T>) => Promise<T>;
};

function loadDotEnv() {
  const envPath = path.join(process.cwd(), ".env");
  if (!existsSync(envPath)) return;
  const text = readFileSync(envPath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

export function normalizeFsPath(filePath: string): string {
  let value = filePath.replace(/\//g, "\\");
  if (value.startsWith("\\\\?\\")) value = value.slice(4);
  value = path.win32.normalize(value);
  return value.toLowerCase();
}

function isPackagedDataFile(filePath: string): boolean {
  const value = normalizeFsPath(filePath);
  // Refuse the current packaged database and any other Windows local
  // application-data operational database named planner.db.
  return (
    /\\planningtool\\data\\/.test(value) ||
    /\\appdata\\local\\[^\\]+\\data\\planner\.db$/.test(value)
  );
}

function extractSqliteSpec(
  databaseUrl: string,
): { relative: boolean; filePath: string } | null {
  const trimmed = databaseUrl.trim();
  if (!/^file:/i.test(trimmed)) return null;
  let spec = trimmed.slice(5);
  const query = spec.indexOf("?");
  if (query >= 0) spec = spec.slice(0, query);
  try {
    spec = decodeURIComponent(spec);
  } catch {
    return null;
  }
  spec = spec.replace(/\\/g, "/");
  if (/^\/\/[^/]/.test(spec) && !/^\/\/localhost\//i.test(spec)) return null;
  if (/^\/\/localhost\//i.test(spec)) spec = spec.slice("//localhost".length);
  if (/^\/+[a-zA-Z]:\//.test(spec)) spec = spec.replace(/^\/+/, "");
  else if (spec.startsWith("/")) return null;
  if (spec.includes("~")) return null;
  return { relative: !/^[a-zA-Z]:\//.test(spec), filePath: spec };
}

export function classifyResetDatabase(
  databaseUrl: string | undefined,
  options: ClassifyOptions,
): DatabaseDecision {
  if (!databaseUrl?.trim()) return { ok: false, message: RESET_REFUSED_MISSING };
  const spec = extractSqliteSpec(databaseUrl);
  if (!spec) return { ok: false, message: RESET_REFUSED_AMBIGUOUS };
  const absolute = spec.relative
    ? path.resolve(options.schemaDir, spec.filePath)
    : path.resolve(spec.filePath);
  let resolved = absolute;
  if (existsSync(absolute)) {
    try {
      resolved = realpathSync.native(absolute);
    } catch {
      return { ok: false, message: RESET_REFUSED_AMBIGUOUS };
    }
  }
  if (isPackagedDataFile(absolute) || isPackagedDataFile(resolved)) {
    return { ok: false, message: RESET_REFUSED_OPERATIONAL };
  }
  if (
    options.operationalFile &&
    existsSync(resolved) &&
    existsSync(options.operationalFile) &&
    options.sameFile?.(resolved, options.operationalFile)
  ) {
    return { ok: false, message: RESET_REFUSED_OPERATIONAL };
  }
  const base = path.win32.basename(resolved).toLowerCase();
  const tmp = normalizeFsPath(options.tmpDir);
  const insideTmp = normalizeFsPath(resolved).startsWith(`${tmp}\\`);
  if (SYNTHETIC_BASENAMES.has(base) || insideTmp) {
    return { ok: true, resolvedPath: resolved };
  }
  return { ok: false, message: RESET_REFUSED_NOT_SYNTHETIC };
}

export function isValidRecoveryEmail(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 254 || /\s/.test(trimmed)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function decideRecoveryRecipient(input: {
  settingValue?: string | null;
  adminRecoveryEmail?: string;
  passwordRecoveryEmail?: string;
}): { ok: true; email: string; writeSetting: boolean } | { ok: false; message: string } {
  const setting = input.settingValue?.trim() ?? "";
  const admin = input.adminRecoveryEmail?.trim() ?? "";
  const password = input.passwordRecoveryEmail?.trim() ?? "";
  if (setting && !isValidRecoveryEmail(setting)) {
    return { ok: false, message: RESET_REFUSED_RECIPIENT };
  }
  if ((admin && !isValidRecoveryEmail(admin)) || (password && !isValidRecoveryEmail(password))) {
    return { ok: false, message: RESET_REFUSED_RECIPIENT };
  }
  if (admin && password && admin.toLowerCase() !== password.toLowerCase()) {
    return { ok: false, message: RESET_REFUSED_RECIPIENT };
  }
  const envEmail = admin || password;
  if (setting && envEmail && setting.toLowerCase() !== envEmail.toLowerCase()) {
    return { ok: false, message: RESET_REFUSED_RECIPIENT };
  }
  if (setting) return { ok: true, email: setting, writeSetting: false };
  if (envEmail) return { ok: true, email: envEmail, writeSetting: true };
  return { ok: false, message: RESET_REFUSED_RECIPIENT };
}

export function planEnvRecoveryLine(envText: string, email: string): string | null {
  if (/^ADMIN_RECOVERY_EMAIL=/m.test(envText)) return null;
  const prefix = envText.endsWith("\n") || envText.length === 0 ? envText : `${envText}\n`;
  let next = `${prefix}\n# Casella secondaria recupero password Admin\nADMIN_RECOVERY_EMAIL="${email}"\n`;
  if (!/^PASSWORD_RECOVERY_EMAIL_ENABLED=/m.test(next)) {
    next += "PASSWORD_RECOVERY_EMAIL_ENABLED=true\n";
  }
  return next;
}

function filesAreIdentical(left: string, right: string): boolean {
  try {
    const a = statSync(left);
    const b = statSync(right);
    return a.dev === b.dev && a.ino === b.ino;
  } catch {
    return false;
  }
}

export async function executeCredentialReset(
  db: ResetDb,
  env: {
    ADMIN_RECOVERY_EMAIL?: string;
    PASSWORD_RECOVERY_EMAIL?: string;
  },
  io: {
    readEnv?: () => string | null;
    writeEnv?: (text: string) => void;
    sendMail?: (email: string) => Promise<{ delivered: string; to: string; outboxPath?: string }>;
    log?: (line: string) => void;
    writeReport?: (text: string) => void;
  } = {},
): Promise<{ ok: true; email: string } | { ok: false; message: string }> {
  const log = io.log ?? (() => undefined);
  const current = await db.appSetting.findUnique({
    where: { key: SETTING_KEYS.adminRecoveryEmail },
  });
  const recipient = decideRecoveryRecipient({
    settingValue: current?.value,
    adminRecoveryEmail: env.ADMIN_RECOVERY_EMAIL,
    passwordRecoveryEmail: env.PASSWORD_RECOVERY_EMAIL,
  });
  if (!recipient.ok) return recipient;

  const recoveryDef = SETTING_DEFINITIONS.find(
    (item) => item.key === SETTING_KEYS.adminRecoveryEmail,
  );
  if (!recoveryDef) return { ok: false, message: RESET_REFUSED_RECIPIENT };

  const lines = [
    "Planning Tool — credenziali dopo reset",
    `Data: ${new Date().toISOString()}`,
    `Mail recupero Admin: ${recipient.email}`,
    "",
    "Al primo accesso Admin cambia obbligatoria la password.",
    "",
  ];

  await db.$transaction(async (tx) => {
    if (recipient.writeSetting) {
      await tx.appSetting.upsert({
        where: { key: SETTING_KEYS.adminRecoveryEmail },
        create: {
          key: SETTING_KEYS.adminRecoveryEmail,
          value: recipient.email,
          label: recoveryDef.label,
          description: recoveryDef.description,
          group: recoveryDef.group,
          valueType: recoveryDef.valueType,
        },
        update: {
          value: recipient.email,
          label: recoveryDef.label,
          description: recoveryDef.description,
        },
      });
    }

    let supplierId: string | null = null;
    const existingSupplier = await tx.supplier.findFirst({
      where: { deletedAt: null },
      orderBy: { createdAt: "asc" },
    });
    if (existingSupplier) {
      supplierId = existingSupplier.id;
    } else {
      const created = await tx.supplier.create({
        data: { code: "FORN-01", name: "Fornitore principale", isActive: true },
      });
      supplierId = created.id;
      log(`Creato fornitore ${created.code}`);
    }

    for (const def of DEMO_USERS) {
      const passwordHash = await hashPassword(def.password);
      const mustChange = def.role === "ADMIN";
      const user = await tx.user.findFirst({
        where: { email: def.email, deletedAt: null },
      });
      if (!user) {
        await tx.user.create({
          data: {
            email: def.email,
            username: def.username,
            fullName: def.fullName,
            role: def.role,
            passwordHash,
            mustChangePassword: mustChange,
            isActive: true,
            status: "ATTIVO",
            supplierId: def.needsSupplier ? supplierId : null,
            passwordUpdatedAt: new Date(),
          },
        });
        log(`CREATO ${def.email}`);
      } else {
        await tx.user.update({
          where: { id: user.id },
          data: {
            passwordHash,
            mustChangePassword: mustChange,
            failedLoginAttempts: 0,
            lockedUntil: null,
            isActive: true,
            status: "ATTIVO",
            passwordUpdatedAt: new Date(),
            supplierId: def.needsSupplier ? (user.supplierId ?? supplierId) : user.supplierId,
          },
        });
        await tx.session.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        log(`OK ${def.email}${mustChange ? " (cambio obbligatorio)" : ""}`);
      }
      lines.push(`${def.role.padEnd(22)} ${def.email}`);
    }
  });

  (io.writeReport ?? ((text: string) => {
    const logsDir = path.join(process.cwd(), "logs");
    mkdirSync(logsDir, { recursive: true });
    writeFileSync(path.join(logsDir, "CREDENZIALI-RESET.txt"), text, "utf8");
  }))(`${lines.join("\n")}\n`);

  if (recipient.writeSetting && io.readEnv && io.writeEnv) {
    const envText = io.readEnv();
    if (envText !== null) {
      const next = planEnvRecoveryLine(envText, recipient.email);
      if (next !== null) io.writeEnv(next);
    }
  }

  const mail = io.sendMail
    ? await io.sendMail(recipient.email)
    : await sendAdminRecoveryPasswordEmail({
        recoveryEmail: recipient.email,
        adminEmail: "admin@local.test",
        adminName: "Amministratore",
        temporaryPassword: DEMO_USERS[0]!.password,
      });
  log(`Mail recupero: ${mail.delivered}`);
  if (mail.outboxPath) log("Outbox aggiornata");
  return { ok: true, email: recipient.email };
}

async function main() {
  loadDotEnv();
  const schemaDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "prisma");
  const localAppData = process.env.LOCALAPPDATA;
  const decision = classifyResetDatabase(process.env.DATABASE_URL, {
    schemaDir,
    tmpDir: os.tmpdir(),
    operationalFile: localAppData
      ? path.join(localAppData, "PlanningTool", "data", "planner.db")
      : undefined,
    sameFile: filesAreIdentical,
  });
  if (!decision.ok) {
    console.error(decision.message);
    process.exitCode = 1;
    return;
  }

  const { prisma } = await import("../src/lib/db");
  try {
    const result = await executeCredentialReset(
      prisma as unknown as ResetDb,
      {
        ADMIN_RECOVERY_EMAIL: process.env.ADMIN_RECOVERY_EMAIL,
        PASSWORD_RECOVERY_EMAIL: process.env.PASSWORD_RECOVERY_EMAIL,
      },
      {
        readEnv: () => {
          const envPath = path.join(process.cwd(), ".env");
          return existsSync(envPath) ? readFileSync(envPath, "utf8") : null;
        },
        writeEnv: (text) => {
          writeFileSync(path.join(process.cwd(), ".env"), text, "utf8");
        },
        log: (line) => console.log(line),
      },
    );
    if (!result.ok) {
      console.error(result.message);
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

function isDirectRun(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return (
    path.normalize(path.resolve(entry)).toLowerCase() ===
    path.normalize(fileURLToPath(import.meta.url)).toLowerCase()
  );
}

if (isDirectRun()) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Reset non completato.");
    process.exitCode = 1;
  });
}
