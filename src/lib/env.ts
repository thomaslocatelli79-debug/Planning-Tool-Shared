/**
 * Lettura centralizzata della configurazione di ambiente, con valori di
 * default sicuri per l'uso in rete locale. Nessun segreto e' presente nel
 * codice: i valori arrivano dal file .env creato dall'installer.
 *
 * Predisposizione accesso futuro via reverse proxy HTTPS / VPN / tunnel
 * approvato IT: non espone l'app direttamente a Internet.
 */
const DEFAULT_SESSION_SECRET =
  "planning-tool-segreto-di-sviluppo-non-usare-in-produzione";

/** Valori tipici da .env.example / template: non ammessi in produzione. */
const FORBIDDEN_SESSION_SECRETS = new Set([
  DEFAULT_SESSION_SECRET,
  "CAMBIARE-QUESTO-VALORE-CON-UNA-STRINGA-CASUALE-LUNGA",
  "change-me",
  "changeme",
  "secret",
]);

function readNumber(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value == null || value.trim() === "") return fallback;
  return ["1", "true", "vero", "si", "yes"].includes(value.trim().toLowerCase());
}

function readList(value: string | undefined): string[] {
  if (!value?.trim()) return [];
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

export const env = {
  get isProduction(): boolean {
    return process.env.NODE_ENV === "production";
  },
  get sessionSecret(): string {
    const secret = process.env.SESSION_SECRET?.trim() ?? "";
    if (!secret || secret.length < 16) {
      if (process.env.NODE_ENV === "production") {
        throw new Error(
          "SESSION_SECRET assente o troppo corto (<16). Impostare un valore casuale nel file .env prima di avviare in produzione.",
        );
      }
      return DEFAULT_SESSION_SECRET;
    }
    if (
      process.env.NODE_ENV === "production" &&
      FORBIDDEN_SESSION_SECRETS.has(secret)
    ) {
      throw new Error(
        "SESSION_SECRET e' ancora il valore di esempio. Generare un segreto casuale (install-windows.ps1 lo fa automaticamente).",
      );
    }
    return secret;
  },
  get sessionTimeoutMinutes(): number {
    return readNumber(process.env.SESSION_TIMEOUT_MINUTES, 480);
  },
  get loginMaxAttempts(): number {
    return readNumber(process.env.LOGIN_MAX_ATTEMPTS, 5);
  },
  get loginLockMinutes(): number {
    return readNumber(process.env.LOGIN_LOCK_MINUTES, 15);
  },
  get backupRetention(): number {
    return readNumber(process.env.BACKUP_RETENTION, 10);
  },
  /** true solo se l'app e' pubblicata dietro reverse proxy HTTPS. */
  get cookieSecure(): boolean {
    return readBoolean(process.env.COOKIE_SECURE, false);
  },
  get companyLabel(): string {
    return process.env.APP_COMPANY_LABEL?.trim() || "Azienda";
  },
  get installerLabel(): string {
    return process.env.APP_INSTALLER_LABEL?.trim() || "Installatore";
  },
  get port(): number {
    return readNumber(process.env.PORT, 3000);
  },
  get databaseUrl(): string {
    return process.env.DATABASE_URL ?? "file:../data/planner.db";
  },
  /** URL pubblico canonico (es. https://planner.azienda.local). */
  get appBaseUrl(): string {
    return process.env.APP_BASE_URL?.trim() || "";
  },
  /** Se true, rispetta X-Forwarded-* da proxy fidato. */
  get trustProxy(): boolean {
    return readBoolean(process.env.TRUST_PROXY, false);
  },
  /** Host ammessi (Host header), vuoto = nessun vincolo aggiuntivo. */
  get allowedHosts(): string[] {
    return readList(process.env.ALLOWED_HOSTS);
  },
  /** Origini CORS consentite; vuoto = same-origin only. */
  get corsOrigins(): string[] {
    return readList(process.env.CORS_ORIGINS);
  },
  get enableHsts(): boolean {
    return readBoolean(process.env.ENABLE_HSTS, false);
  },
  get passwordMinLength(): number {
    return readNumber(process.env.PASSWORD_MIN_LENGTH, 10);
  },
  /** Percorso opzionale per copia backup off-PC (NAS, secondo disco, share). */
  get backupSecondaryPath(): string {
    return process.env.BACKUP_SECONDARY_PATH?.trim() || "";
  },
  /** Giorni senza backup locale riuscito prima di warning salute. */
  get backupMaxAgeDays(): number {
    return readNumber(process.env.BACKUP_MAX_AGE_DAYS, 7);
  },
  get diskWarnGb(): number {
    return readNumber(process.env.DISK_WARN_GB, 5);
  },
  get diskCriticalGb(): number {
    return readNumber(process.env.DISK_CRITICAL_GB, 1);
  },
  /** Casella secondaria per recupero password Admin (vuota = disabilitata). */
  get adminRecoveryEmail(): string {
    return (
      process.env.ADMIN_RECOVERY_EMAIL?.trim() ||
      process.env.PASSWORD_RECOVERY_EMAIL?.trim() ||
      ""
    );
  },
  /** true se APP_BASE_URL e' HTTPS ma COOKIE_SECURE e' false. */
  get httpsCookieMismatch(): boolean {
    const base = this.appBaseUrl.toLowerCase();
    return base.startsWith("https://") && !this.cookieSecure;
  },
} as const;
