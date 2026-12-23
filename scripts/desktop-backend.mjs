/**
 * Avvio backend Next standalone per Planning Tool (packaged).
 * Nessuna console utente: stdout/err vanno nei log persistenti.
 */
import { createHash, randomBytes, randomUUID, scrypt as scryptCallback } from "node:crypto";
import { createRequire } from "node:module";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  appendFileSync,
  copyFileSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PRODUCT_FOLDER = "PlanningTool";
const DEFAULT_PORT = 18765;
const DEFAULT_BIND = "127.0.0.1";

function logLine(logFile, message) {
  const line = `[${new Date().toISOString()}] ${message}\n`;
  try {
    appendFileSync(logFile, line, "utf8");
  } catch {
    // ignore
  }
}

function localAppData() {
  return (
    process.env.LOCALAPPDATA ||
    path.join(process.env.USERPROFILE || "", "AppData", "Local")
  );
}

function dataRoot() {
  if (process.env.PLANNING_DATA_DIR?.trim()) {
    return path.resolve(process.env.PLANNING_DATA_DIR.trim());
  }
  return path.join(localAppData(), PRODUCT_FOLDER);
}

function defaultConfig() {
  return {
    appMode: "local",
    serverUrl: `http://${DEFAULT_BIND}:${DEFAULT_PORT}`,
    port: DEFAULT_PORT,
    bind: DEFAULT_BIND,
    healthPath: "/api/health",
    startupTimeoutMs: 90000,
  };
}

function loadConfig(configPath) {
  const fallback = defaultConfig();
  if (!existsSync(configPath)) {
    writeFileSync(configPath, `${JSON.stringify(fallback, null, 2)}\n`, "utf8");
    return fallback;
  }
  try {
    const raw = JSON.parse(readFileSync(configPath, "utf8"));
    const port = Number(raw.port || raw.PORT || fallback.port) || fallback.port;
    const bind = String(raw.bind || fallback.bind);
    const serverUrl = String(
      raw.serverUrl || raw.APP_SERVER_URL || `http://${bind}:${port}`,
    ).replace(/\/$/, "");
    return {
      appMode: raw.appMode === "remote" || raw.APP_MODE === "remote" ? "remote" : "local",
      serverUrl,
      port,
      bind,
      healthPath: String(raw.healthPath || fallback.healthPath),
      startupTimeoutMs: Number(raw.startupTimeoutMs) || fallback.startupTimeoutMs,
    };
  } catch {
    return fallback;
  }
}

function ensureSecret(secretPath) {
  if (existsSync(secretPath)) {
    const existing = readFileSync(secretPath, "utf8").trim();
    if (existing.length >= 16) return existing;
  }
  const secret = randomBytes(48).toString("base64url");
  writeFileSync(secretPath, secret, { encoding: "utf8" });
  return secret;
}

function splitSqliteStatements(sql) {
  return sql
    .replace(/\r\n/g, "\n")
    .split(";")
    .map((part) =>
      part
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim(),
    )
    .filter(Boolean);
}

async function migrateDeploy(prisma, migrationsDir, logFile) {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id" TEXT PRIMARY KEY NOT NULL,
      "checksum" TEXT NOT NULL,
      "finished_at" DATETIME,
      "migration_name" TEXT NOT NULL,
      "logs" TEXT,
      "rolled_back_at" DATETIME,
      "started_at" DATETIME NOT NULL DEFAULT current_timestamp,
      "applied_steps_count" INTEGER NOT NULL DEFAULT 0
    )
  `);
  const appliedRows = await prisma.$queryRawUnsafe(
    `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`,
  );
  const applied = new Set(
    (appliedRows ?? []).map((row) => String(row.migration_name)),
  );
  const names = readdirSync(migrationsDir)
    .filter((name) => existsSync(path.join(migrationsDir, name, "migration.sql")))
    .sort();
  for (const name of names) {
    if (applied.has(name)) continue;
    const sqlPath = path.join(migrationsDir, name, "migration.sql");
    const sql = readFileSync(sqlPath, "utf8");
    if (/migrate\s+reset/i.test(sql) || /drop\s+table\s+if\s+exists\s+"User"/i.test(sql)) {
      throw new Error(`Migration rifiutata (potenzialmente distruttiva): ${name}`);
    }
    logLine(logFile, `Applicazione migration ${name}`);
    const checksum = createHash("sha256").update(sql).digest("hex");
    const id = randomUUID();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "_prisma_migrations" (id, checksum, migration_name, started_at, applied_steps_count) VALUES ('${id}', '${checksum}', '${name.replace(/'/g, "''")}', CURRENT_TIMESTAMP, 0)`,
    );
    for (const statement of splitSqliteStatements(sql)) {
      await prisma.$executeRawUnsafe(statement);
    }
    await prisma.$executeRawUnsafe(
      `UPDATE "_prisma_migrations" SET finished_at = CURRENT_TIMESTAMP, applied_steps_count = 1 WHERE id = '${id}'`,
    );
  }
}

function scrypt(password, salt, keyLength, options) {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

async function hashPassword(plain) {
  const salt = randomBytes(16);
  const derived = await scrypt(plain.normalize("NFKC"), salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return [
    "scrypt",
    16384,
    8,
    1,
    salt.toString("base64"),
    derived.toString("base64"),
  ].join("$");
}

function generateTemporaryPassword() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lowercase = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const special = "!@#$%";
  const pick = (alphabet) => alphabet[randomBytes(1)[0] % alphabet.length];
  const required = [pick(letters), pick(lowercase), pick(digits), pick(special)];
  const all = letters + lowercase + digits + special;
  while (required.length < 12) required.push(pick(all));
  for (let i = required.length - 1; i > 0; i -= 1) {
    const j = randomBytes(1)[0] % (i + 1);
    const tmp = required[i];
    required[i] = required[j];
    required[j] = tmp;
  }
  return required.join("");
}

async function seedCatalogs(prisma, seedFile, logFile) {
  if (!existsSync(seedFile)) {
    logLine(logFile, "desktop-seed.json assente: cataloghi non precaricati.");
    return;
  }
  const payload = JSON.parse(readFileSync(seedFile, "utf8"));
  for (const setting of payload.settings ?? []) {
    await prisma.appSetting.upsert({
      where: { key: setting.key },
      update: {
        label: setting.label,
        description: setting.description,
        group: setting.group,
        valueType: setting.valueType,
      },
      create: {
        key: setting.key,
        value: setting.defaultValue,
        label: setting.label,
        description: setting.description,
        group: setting.group,
        valueType: setting.valueType,
      },
    });
  }
  for (const catalog of payload.catalogs ?? []) {
    for (const [index, item] of (catalog.items ?? []).entries()) {
      await prisma.configOption.upsert({
        where: { category_code: { category: catalog.category, code: item.code } },
        update: { label: item.label, sortOrder: index },
        create: {
          category: catalog.category,
          code: item.code,
          label: item.label,
          sortOrder: index,
          requiresText: Boolean(item.requiresText),
          isActive: true,
        },
      });
    }
  }
  logLine(logFile, "Cataloghi e impostazioni allineati.");
}

async function seedIfEmpty(prisma, configDir, logFile) {
  const users = await prisma.user.count({ where: { deletedAt: null } });
  if (users > 0) {
    logLine(logFile, "Seed saltato: utenti già presenti.");
    return;
  }
  const roles = [
    ["ADMIN", "Amministratore", 1],
    ["OPERATIONS_MANAGER", "Responsabile Operations", 2],
    ["PLANNER", "Planner", 3],
    ["HS_USER", "Utente H&S", 4],
    ["INSTALLATORE", "Installatore (legacy)", 5],
    ["INSTALLATORE_ADMIN", "Installatore admin fornitore", 6],
    ["INSTALLATORE_USER", "Installatore operativo", 7],
    ["VIEWER", "Sola lettura", 8],
  ];
  for (const [code, label, sortOrder] of roles) {
    await prisma.role.upsert({
      where: { code },
      update: { label, sortOrder },
      create: {
        code,
        label,
        description: label,
        sortOrder,
        isSystem: true,
      },
    });
  }
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD?.trim() || generateTemporaryPassword();
  const passwordHash = await hashPassword(password);
  await prisma.user.create({
    data: {
      email: "admin@local.test",
      username: "admin",
      fullName: "Amministratore",
      role: "ADMIN",
      passwordHash,
      isActive: true,
      mustChangePassword: true,
    },
  });
  const notePath = path.join(configDir, "ADMIN-PRIMO-ACCESSO.txt");
  writeFileSync(
    notePath,
    [
      "Planning Tool — primo accesso",
      "",
      "Utente: admin@local.test",
      `Password temporanea: ${password}`,
      "",
      "Cambio password obbligatorio al primo accesso.",
      "Questo file non va copiato in Git né condiviso.",
      "",
    ].join("\n"),
    "utf8",
  );
  logLine(logFile, `Admin bootstrap creato. Password temporanea in ${notePath}`);
}

function sqliteHeaderOk(file) {
  try {
    const buf = readFileSync(file);
    return buf.subarray(0, 16).toString("utf8").startsWith("SQLite format 3");
  } catch {
    return false;
  }
}

function packagedDbPresent(dbFile) {
  try {
    return existsSync(dbFile) && statSync(dbFile).size > 0;
  } catch {
    return false;
  }
}

function importLegacyDatabaseOnce(dbFile, configDir, logFile) {
  if (packagedDbPresent(dbFile)) {
    logLine(
      logFile,
      `DB packaged già presente (${statSync(dbFile).size} byte): nessun import legacy.`,
    );
    return;
  }

  let extraPath = "";
  try {
    const cfg = JSON.parse(readFileSync(path.join(configDir, "app.json"), "utf8"));
    extraPath = String(cfg.legacyDatabasePath || cfg.LEGACY_DATABASE_PATH || "").trim();
  } catch {
    extraPath = "";
  }

  const local = localAppData();
  const candidates = [
    process.env.PLANNING_LEGACY_DB?.trim(),
    extraPath,
    path.join(local, PRODUCT_FOLDER, "import", "planner.db"),
  ].filter(Boolean);

  for (const source of candidates) {
    if (!existsSync(source)) continue;
    let bytes = 0;
    try {
      bytes = statSync(source).size;
    } catch {
      continue;
    }
    if (bytes <= 0 || !sqliteHeaderOk(source)) continue;
    mkdirSync(path.dirname(dbFile), { recursive: true });
    copyFileSync(source, dbFile);
    for (const suffix of ["-wal", "-shm"]) {
      if (existsSync(`${source}${suffix}`)) {
        copyFileSync(`${source}${suffix}`, `${dbFile}${suffix}`);
      }
    }
    writeFileSync(
      path.join(configDir, "legacy-import.json"),
      `${JSON.stringify(
        {
          source,
          dest: dbFile,
          importedAt: new Date().toISOString(),
          bytes,
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    logLine(logFile, `Import DB legacy una tantum da ${source} → ${dbFile} (${bytes} byte).`);
    return;
  }

  logLine(
    logFile,
    "Nessun DB legacy trovato. Primo avvio con database vuoto. Per importare: copiare planner.db in %LOCALAPPDATA%\\PlanningTool\\import\\ prima del primo avvio, oppure PLANNING_LEGACY_DB.",
  );
}

async function main() {
  process.env.PLANNING_PACKAGED = process.env.PLANNING_PACKAGED || "1";
  process.env.NODE_ENV = "production";

  const root = dataRoot();
  const dataDir = path.join(root, "data");
  const backupDir = process.env.PLANNING_BACKUP_DIR || path.join(root, "backups");
  const logDir = process.env.PLANNING_LOG_DIR || path.join(root, "logs");
  const configDir = path.join(root, "config");
  const runtimeDir = path.join(root, "runtime");
  for (const dir of [root, dataDir, backupDir, logDir, configDir, runtimeDir]) {
    mkdirSync(dir, { recursive: true });
  }

  const logFile = path.join(logDir, "backend.log");
  const config = loadConfig(path.join(configDir, "app.json"));
  if (config.appMode === "remote") {
    logLine(logFile, "APP_MODE=remote: backend locale non avviato.");
    process.exit(0);
  }

  const dbFile = path.join(dataDir, "planner.db");
  const dbUrl = `file:${dbFile.replace(/\\/g, "/")}`;
  process.env.DATABASE_URL = dbUrl;
  process.env.PLANNING_BACKUP_DIR = backupDir;
  process.env.PLANNING_LOG_DIR = logDir;
  process.env.PORT = String(config.port);
  process.env.HOSTNAME = config.bind;
  process.env.HOST = config.bind;
  process.env.SESSION_SECRET = ensureSecret(path.join(configDir, "session.key"));
  process.env.TZ = process.env.TZ || "Europe/Rome";

  logLine(logFile, `Avvio backend locale bind=${config.bind} port=${config.port} db=${dbFile}`);
  importLegacyDatabaseOnce(dbFile, configDir, logFile);

  const backendDir = existsSync(path.join(__dirname, "server.js"))
    ? __dirname
    : path.join(__dirname, "backend");
  if (!existsSync(path.join(backendDir, "server.js"))) {
    throw new Error(`server.js non trovato in ${backendDir}`);
  }

  process.chdir(backendDir);
  const require = createRequire(path.join(backendDir, "package.json"));
  const { PrismaClient } = require("@prisma/client");
  const prisma = new PrismaClient();
  try {
    const migrationsDir = existsSync(path.join(backendDir, "prisma", "migrations"))
      ? path.join(backendDir, "prisma", "migrations")
      : path.join(__dirname, "prisma", "migrations");
    await migrateDeploy(prisma, migrationsDir, logFile);
    await seedIfEmpty(prisma, configDir, logFile);
    await seedCatalogs(prisma, path.join(backendDir, "desktop-seed.json"), logFile);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logLine(logFile, `ERRORE migration/seed: ${message}`);
    throw error;
  } finally {
    await prisma.$disconnect();
  }

  writeFileSync(path.join(runtimeDir, "backend.pid"), String(process.pid), "utf8");
  logLine(logFile, `Caricamento Next standalone (pid ${process.pid})`);
  await import(pathToFileURL(path.join(backendDir, "server.js")).href);
}

main().catch((error) => {
  const root = dataRoot();
  const logFile = path.join(root, "logs", "backend.log");
  mkdirSync(path.dirname(logFile), { recursive: true });
  logLine(logFile, `AVVIO FALLITO: ${error instanceof Error ? error.stack || error.message : error}`);
  process.exit(1);
});
