/**
 * Resolve SQLite DATABASE_URL values for Prisma runtime.
 *
 * Documented URLs such as file:../data/planner.db are relative to the Prisma
 * schema directory. Next.js standalone starts with cwd set to
 * .next/standalone, so a relative URL would otherwise miss the project
 * database. Absolute URLs are left unchanged.
 */
import path from "node:path";

export function resolveProjectRoot(cwd: string = process.cwd()): string {
  const normalised = cwd.replace(/[\\/]+$/, "");
  if (/[\\/]\.next[\\/]standalone$/i.test(normalised)) {
    return path.resolve(normalised, "..", "..");
  }
  return normalised;
}

function stripFilePrefix(databaseUrl: string): string {
  let raw = databaseUrl.slice("file:".length);
  if (raw.startsWith("///")) {
    raw = raw.slice(3);
  } else if (raw.startsWith("//localhost/")) {
    raw = raw.slice("//localhost/".length);
  }
  return raw;
}

function isAbsoluteSqlitePath(filePath: string): boolean {
  return path.isAbsolute(filePath) || /^[A-Za-z]:[\\/]/.test(filePath);
}

export function resolveSqliteDatabaseUrl(
  databaseUrl: string,
  cwd: string = process.cwd(),
): string {
  if (!databaseUrl.startsWith("file:")) return databaseUrl;
  const raw = stripFilePrefix(databaseUrl);
  if (isAbsoluteSqlitePath(raw)) {
    return `file:${raw.replace(/\\/g, "/")}`;
  }
  const schemaDir = path.join(resolveProjectRoot(cwd), "prisma");
  const absolute = path.resolve(schemaDir, raw).replace(/\\/g, "/");
  return `file:${absolute}`;
}

export function resolveSqliteDatabasePath(
  databaseUrl: string,
  cwd: string = process.cwd(),
): string {
  const resolved = resolveSqliteDatabaseUrl(databaseUrl, cwd);
  const raw = resolved.startsWith("file:") ? stripFilePrefix(resolved) : resolved;
  return path.resolve(raw);
}

export function applyResolvedSqliteDatabaseUrl(
  env: NodeJS.Dict<string> = process.env,
  cwd: string = process.cwd(),
): string | undefined {
  const current = env.DATABASE_URL?.trim();
  if (!current) return undefined;
  const resolved = resolveSqliteDatabaseUrl(current, cwd);
  env.DATABASE_URL = resolved;
  return resolved;
}
