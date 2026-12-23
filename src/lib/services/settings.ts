/**
 * Lettura delle impostazioni applicative salvate a database, con fallback
 * ai valori di ambiente e ai default del catalogo. Le letture sono
 * memorizzate per pochi secondi: le impostazioni cambiano raramente e
 * questo evita una query per ogni richiesta.
 */
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import {
  DEFAULT_PASSWORD_POLICY,
  type PasswordPolicy,
} from "@/lib/auth/password";
import {
  SETTING_DEFINITIONS,
  SETTING_KEYS,
  settingDefinition,
} from "@/lib/domain/settings";

const CACHE_TTL_MS = 5_000;

let cache: { values: Map<string, string>; expiresAt: number } | null = null;

export function invalidateSettingsCache(): void {
  cache = null;
}

async function readValues(): Promise<Map<string, string>> {
  const now = Date.now();
  if (cache && cache.expiresAt > now) return cache.values;

  const values = new Map<string, string>();
  for (const definition of SETTING_DEFINITIONS) {
    values.set(definition.key, definition.defaultValue);
  }

  try {
    const rows = await prisma.appSetting.findMany({
      select: { key: true, value: true },
    });
    for (const row of rows) values.set(row.key, row.value);
  } catch {
    // Database non ancora inizializzato: restano i default del catalogo.
  }

  cache = { values, expiresAt: now + CACHE_TTL_MS };
  return values;
}

async function readText(key: string, fallback: string): Promise<string> {
  const values = await readValues();
  const value = values.get(key)?.trim();
  return value && value.length > 0 ? value : fallback;
}

async function readNumber(key: string, fallback: number): Promise<number> {
  const raw = await readText(key, String(fallback));
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  const definition = settingDefinition(key);
  if (definition?.min != null && parsed < definition.min) return definition.min;
  if (definition?.max != null && parsed > definition.max) return definition.max;
  return parsed;
}

async function readBoolean(key: string, fallback: boolean): Promise<boolean> {
  const raw = (await readText(key, String(fallback))).toLowerCase();
  if (["1", "true", "si", "vero"].includes(raw)) return true;
  if (["0", "false", "no", "falso"].includes(raw)) return false;
  return fallback;
}

export const settings = {
  companyLabel: () => readText(SETTING_KEYS.companyLabel, env.companyLabel),
  installerLabel: () => readText(SETTING_KEYS.installerLabel, env.installerLabel),
  sessionMinutes: () =>
    readNumber(SETTING_KEYS.sessionMinutes, env.sessionTimeoutMinutes),
  backupRetention: () =>
    readNumber(SETTING_KEYS.backupRetention, env.backupRetention),
  upcomingHorizonDays: () => readNumber(SETTING_KEYS.upcomingHorizonDays, 14),
  greenLightNoticeDays: () => readNumber(SETTING_KEYS.greenLightNoticeDays, 3),
  requireGreenLightBeforeStart: () =>
    readBoolean(SETTING_KEYS.requireGreenLightBeforeStart, true),
  passwordMinLength: () =>
    readNumber(SETTING_KEYS.passwordMinLength, DEFAULT_PASSWORD_POLICY.minLength),
  passwordRequireUpper: () =>
    readBoolean(SETTING_KEYS.passwordRequireUpper, DEFAULT_PASSWORD_POLICY.requireUpper),
  passwordRequireLower: () =>
    readBoolean(SETTING_KEYS.passwordRequireLower, DEFAULT_PASSWORD_POLICY.requireLower),
  passwordRequireNumber: () =>
    readBoolean(
      SETTING_KEYS.passwordRequireNumber,
      DEFAULT_PASSWORD_POLICY.requireNumber,
    ),
  passwordRequireSpecial: () =>
    readBoolean(
      SETTING_KEYS.passwordRequireSpecial,
      DEFAULT_PASSWORD_POLICY.requireSpecial,
    ),
  temporaryPasswordLength: () =>
    readNumber(SETTING_KEYS.temporaryPasswordLength, 12),
  adminRecoveryEmail: () =>
    readText(
      SETTING_KEYS.adminRecoveryEmail,
      process.env.ADMIN_RECOVERY_EMAIL?.trim() ||
        process.env.PASSWORD_RECOVERY_EMAIL?.trim() ||
        "",
    ),
  loginMaxAttempts: () =>
    readNumber(SETTING_KEYS.loginMaxAttempts, env.loginMaxAttempts),
  loginLockMinutes: () =>
    readNumber(SETTING_KEYS.loginLockMinutes, env.loginLockMinutes),
  attachmentsEnabled: () =>
    readBoolean(SETTING_KEYS.attachmentsEnabled, true),
  attachmentsProvider: () =>
    readText(SETTING_KEYS.attachmentsProvider, "EXTERNAL_LINK"),
  forcePlanningEnabled: () =>
    readBoolean(SETTING_KEYS.forcePlanningEnabled, false),
  completionDelayHours: () =>
    readNumber(SETTING_KEYS.completionDelayHours, 24),
  async passwordPolicy(): Promise<PasswordPolicy> {
    const [minLength, requireUpper, requireLower, requireNumber, requireSpecial] =
      await Promise.all([
        settings.passwordMinLength(),
        settings.passwordRequireUpper(),
        settings.passwordRequireLower(),
        settings.passwordRequireNumber(),
        settings.passwordRequireSpecial(),
      ]);
    return {
      minLength,
      requireUpper,
      requireLower,
      requireNumber,
      requireSpecial,
    };
  },
} as const;

export type OrganizationLabels = { company: string; installer: string };

export async function organizationLabels(): Promise<OrganizationLabels> {
  const [company, installer] = await Promise.all([
    settings.companyLabel(),
    settings.installerLabel(),
  ]);
  return { company, installer };
}
