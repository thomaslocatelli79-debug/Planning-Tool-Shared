/**
 * Configurazione runtime della shell desktop.
 * Identità di upgrade Windows (cartella dati, crate) resta PlanningTool.
 * Funzioni pure: usate da test, da Next (path dati) e documentate per il launcher.
 * Development senza PLANNING_PACKAGED resta sul layout attuale (cwd/data).
 */
import path from "node:path";
import {
  PRODUCT_NAME,
  WINDOWS_DATA_FOLDER,
  WINDOWS_INSTALL_PRODUCT_NAME,
} from "@/lib/domain/product-branding";

export const DESKTOP_PRODUCT_NAME = PRODUCT_NAME;
export const DESKTOP_INSTALL_PRODUCT_NAME = WINDOWS_INSTALL_PRODUCT_NAME;
export const DESKTOP_APP_FOLDER = WINDOWS_DATA_FOLDER;
export const DESKTOP_DEFAULT_PORT = 18765;
export const DESKTOP_DEFAULT_BIND = "127.0.0.1";
export const DESKTOP_HEALTH_PATH = "/api/health";
export const DESKTOP_STARTUP_TIMEOUT_MS = 90_000;
export const DESKTOP_HEALTH_RETRY_MS = 400;

export type DesktopAppMode = "local" | "remote";

export type DesktopAppConfig = {
  appMode: DesktopAppMode;
  serverUrl: string;
  port: number;
  bind: string;
  healthPath: string;
  startupTimeoutMs: number;
};

export type DesktopPaths = {
  root: string;
  dataDir: string;
  backupDir: string;
  logDir: string;
  configDir: string;
  runtimeDir: string;
  databaseFile: string;
};

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

export function isPackagedRuntime(
  env: NodeJS.Dict<string> = process.env,
): boolean {
  const flag = (env.PLANNING_PACKAGED ?? "").trim().toLowerCase();
  return flag === "1" || flag === "true" || flag === "yes";
}

export function defaultDesktopConfig(): DesktopAppConfig {
  return {
    appMode: "local",
    serverUrl: `http://${DESKTOP_DEFAULT_BIND}:${DESKTOP_DEFAULT_PORT}`,
    port: DESKTOP_DEFAULT_PORT,
    bind: DESKTOP_DEFAULT_BIND,
    healthPath: DESKTOP_HEALTH_PATH,
    startupTimeoutMs: DESKTOP_STARTUP_TIMEOUT_MS,
  };
}

export function parseDesktopAppConfig(raw: unknown): DesktopAppConfig {
  const fallback = defaultDesktopConfig();
  if (!raw || typeof raw !== "object") return fallback;
  const input = raw as Record<string, unknown>;
  const appMode: DesktopAppMode =
    input.appMode === "remote" || input.APP_MODE === "remote" ? "remote" : "local";

  const portRaw = input.port ?? input.PORT;
  const port =
    typeof portRaw === "number" && Number.isFinite(portRaw) && portRaw > 0
      ? Math.floor(portRaw)
      : typeof portRaw === "string" && /^\d+$/.test(portRaw.trim())
        ? Number.parseInt(portRaw.trim(), 10)
        : fallback.port;

  const bind =
    typeof input.bind === "string" && input.bind.trim()
      ? input.bind.trim()
      : fallback.bind;

  const serverUrlRaw = input.serverUrl ?? input.APP_SERVER_URL;
  const serverUrl =
    typeof serverUrlRaw === "string" && serverUrlRaw.trim()
      ? serverUrlRaw.trim().replace(/\/$/, "")
      : appMode === "remote"
        ? ""
        : `http://${bind}:${port}`;

  const healthPath =
    typeof input.healthPath === "string" && input.healthPath.trim()
      ? input.healthPath.trim()
      : fallback.healthPath;

  const timeoutRaw = input.startupTimeoutMs;
  const startupTimeoutMs =
    typeof timeoutRaw === "number" && timeoutRaw >= 5_000
      ? Math.floor(timeoutRaw)
      : fallback.startupTimeoutMs;

  return {
    appMode,
    serverUrl,
    port: extractPortFromUrl(serverUrl) ?? port,
    bind: extractHostFromUrl(serverUrl) ?? bind,
    healthPath: healthPath.startsWith("/") ? healthPath : `/${healthPath}`,
    startupTimeoutMs,
  };
}

export function extractHostFromUrl(url: string): string | null {
  try {
    return new URL(url).hostname || null;
  } catch {
    return null;
  }
}

export function extractPortFromUrl(url: string): number | null {
  try {
    const parsed = new URL(url);
    if (parsed.port) return Number.parseInt(parsed.port, 10);
    if (parsed.protocol === "https:") return 443;
    if (parsed.protocol === "http:") return 80;
    return null;
  } catch {
    return null;
  }
}

export function isLoopbackHost(host: string): boolean {
  return LOCAL_HOSTS.has(host.trim().toLowerCase());
}

export function shouldOpenInSystemBrowser(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:") return true;
    if (parsed.protocol === "http:" && !isLoopbackHost(parsed.hostname)) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function isInternalPlannerUrl(url: string, config: DesktopAppConfig): boolean {
  try {
    const parsed = new URL(url);
    const expected = new URL(config.serverUrl);
    return (
      parsed.protocol === expected.protocol &&
      parsed.hostname === expected.hostname &&
      (parsed.port || defaultPort(parsed.protocol)) ===
        (expected.port || defaultPort(expected.protocol))
    );
  } catch {
    return false;
  }
}

function defaultPort(protocol: string): string {
  return protocol === "https:" ? "443" : "80";
}

export function resolveWindowsLocalAppData(
  env: NodeJS.Dict<string> = process.env,
): string {
  const local = env.LOCALAPPDATA?.trim();
  if (local) return local;
  const home = env.USERPROFILE?.trim() || env.HOME?.trim();
  if (home) return path.join(home, "AppData", "Local");
  return path.resolve(/*turbopackIgnore: true*/ ".");
}

export function resolveDesktopRoot(
  env: NodeJS.Dict<string> = process.env,
): string {
  const override = env.PLANNING_DATA_ROOT?.trim() || env.PLANNING_DATA_DIR?.trim();
  if (override) return path.resolve(/*turbopackIgnore: true*/ override);
  if (isPackagedRuntime(env)) {
    return path.join(resolveWindowsLocalAppData(env), DESKTOP_APP_FOLDER);
  }
  return path.resolve(/*turbopackIgnore: true*/ env.INIT_CWD || process.cwd());
}

export function resolveDesktopPaths(
  env: NodeJS.Dict<string> = process.env,
  cwd: string = process.cwd(),
): DesktopPaths {
  const packaged = isPackagedRuntime(env);
  const root = packaged
    ? resolveDesktopRoot(env)
    : path.resolve(/*turbopackIgnore: true*/ cwd);
  const dataDir = packaged
    ? path.join(root, "data")
    : path.join(cwd, "data");
  const backupDir = env.PLANNING_BACKUP_DIR?.trim()
    ? path.resolve(/*turbopackIgnore: true*/ env.PLANNING_BACKUP_DIR.trim())
    : packaged
      ? path.join(root, "backups")
      : path.join(cwd, "backups");
  const logDir = env.PLANNING_LOG_DIR?.trim()
    ? path.resolve(/*turbopackIgnore: true*/ env.PLANNING_LOG_DIR.trim())
    : packaged
      ? path.join(root, "logs")
      : path.join(cwd, "logs");
  const configDir = packaged ? path.join(root, "config") : path.join(cwd);
  const runtimeDir = packaged
    ? path.join(root, "runtime")
    : path.join(cwd, "logs");
  return {
    root: packaged ? root : cwd,
    dataDir,
    backupDir,
    logDir,
    configDir,
    runtimeDir,
    databaseFile: path.join(dataDir, "planner.db"),
  };
}

/** Prisma accetta slash; su Windows evita backslash nel file: URL. */
export function toPrismaSqliteUrl(absoluteDbPath: string): string {
  const normalized = path.resolve(/*turbopackIgnore: true*/ absoluteDbPath).replace(/\\/g, "/");
  return `file:${normalized}`;
}

export function healthUrl(config: DesktopAppConfig): string {
  const base = config.serverUrl.replace(/\/$/, "");
  return `${base}${config.healthPath}`;
}

export type BackendLaunchDecision =
  | { action: "reuse"; reason: "healthy-existing" }
  | { action: "start"; reason: "not-running" }
  | { action: "fail"; reason: "port-busy-foreign"; detail: string }
  | { action: "skip"; reason: "remote-mode" };

export function decideBackendLaunch(input: {
  appMode: DesktopAppMode;
  healthOk: boolean;
  portBusy: boolean;
  portOwnerIsOurs: boolean;
}): BackendLaunchDecision {
  if (input.appMode === "remote") {
    return { action: "skip", reason: "remote-mode" };
  }
  if (input.healthOk) {
    return { action: "reuse", reason: "healthy-existing" };
  }
  if (input.portBusy && !input.portOwnerIsOurs) {
    return {
      action: "fail",
      reason: "port-busy-foreign",
      detail:
        "La porta locale e' occupata da un altro programma. Cambia APP_SERVER_URL in config/app.json oppure libera la porta.",
    };
  }
  return { action: "start", reason: "not-running" };
}

export function shouldKillBackendOnExit(input: {
  weSpawnedBackend: boolean;
  reusedExisting: boolean;
}): boolean {
  return input.weSpawnedBackend && !input.reusedExisting;
}

export type SqlStatementSplit = string[];

/** Spezza migration.sql SQLite in statement singoli (nessun migrate reset). */
export function splitSqliteStatements(sql: string): SqlStatementSplit {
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
    .filter((part) => part.length > 0);
}

export function pendingMigrationNames(
  available: string[],
  alreadyApplied: string[],
): string[] {
  const done = new Set(alreadyApplied);
  return [...available].sort().filter((name) => !done.has(name));
}

export function buildHealthPayload(now: Date = new Date()) {
  return {
    ok: true as const,
    service: "planning-tool",
    time: now.toISOString(),
  };
}

export const STARTUP_USER_ERROR =
  `${PRODUCT_NAME} non è riuscito ad avviarsi. Riprova oppure consulta il log tecnico.`;

export const SQLITE_HEADER = "SQLite format 3";

export type PackagedDbBootstrapDecision =
  | { action: "use-existing"; reason: "packaged-present" }
  | { action: "import-legacy"; source: string; reason: "first-run-legacy" }
  | { action: "create-empty"; reason: "no-legacy" };

export type LegacyDbCandidate = {
  path: string;
  exists: boolean;
  bytes: number;
  sqliteHeaderOk?: boolean;
};

export function packagedDatabaseAlreadyPresent(input: {
  exists: boolean;
  bytes: number;
}): boolean {
  return input.exists && input.bytes > 0;
}

export function looksLikeSqliteHeader(header: string | Buffer | Uint8Array): boolean {
  const text =
    typeof header === "string"
      ? header
      : Buffer.from(header).toString("utf8");
  return text.startsWith(SQLITE_HEADER);
}

/**
 * Candidati legacy generalizzabili. Nessun path utente/repo hardcoded.
 * Priorità: env PLANNING_LEGACY_DB, config, cartella import drop-in di PlanningTool.
 */
export function packagedLegacyDbCandidates(
  env: NodeJS.Dict<string> = process.env,
  extraFromConfig?: string | null,
): string[] {
  const out: string[] = [];
  const push = (value?: string | null) => {
    const trimmed = value?.trim();
    if (trimmed) out.push(path.resolve(/*turbopackIgnore: true*/ trimmed));
  };
  push(env.PLANNING_LEGACY_DB);
  push(extraFromConfig);
  const local = resolveWindowsLocalAppData(env);
  push(path.join(local, DESKTOP_APP_FOLDER, "import", "planner.db"));
  return [...new Set(out)];
}

export function decidePackagedDatabaseBootstrap(input: {
  packagedExists: boolean;
  packagedBytes: number;
  candidates: LegacyDbCandidate[];
}): PackagedDbBootstrapDecision {
  if (packagedDatabaseAlreadyPresent({
    exists: input.packagedExists,
    bytes: input.packagedBytes,
  })) {
    return { action: "use-existing", reason: "packaged-present" };
  }
  const legacy = input.candidates.find(
    (row) =>
      row.exists &&
      row.bytes > 0 &&
      row.sqliteHeaderOk !== false,
  );
  if (legacy) {
    return { action: "import-legacy", source: legacy.path, reason: "first-run-legacy" };
  }
  return { action: "create-empty", reason: "no-legacy" };
}
