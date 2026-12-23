/**
 * Catalogo delle impostazioni modificabili dall'interfaccia.
 * Il seed crea queste voci; la pagina /impostazioni le mostra e le aggiorna.
 * Ogni voce e' realmente letta dall'applicazione (vedi lib/services/settings.ts).
 */
export type SettingValueType = "TESTO" | "NUMERO" | "BOOLEANO";

export type SettingDefinition = {
  key: string;
  label: string;
  description: string;
  group: string;
  valueType: SettingValueType;
  defaultValue: string;
  min?: number;
  max?: number;
};

export const SETTING_KEYS = {
  companyLabel: "ETICHETTA_AZIENDA",
  installerLabel: "ETICHETTA_INSTALLATORE",
  sessionMinutes: "SESSIONE_MINUTI",
  backupRetention: "BACKUP_DA_CONSERVARE",
  upcomingHorizonDays: "ORIZZONTE_IMMINENTI_GIORNI",
  greenLightNoticeDays: "PREAVVISO_GREEN_LIGHT_GIORNI",
  requireGreenLightBeforeStart: "RICHIEDI_GREEN_LIGHT_PER_AVVIO",
  passwordMinLength: "PASSWORD_LUNGHEZZA_MINIMA",
  passwordRequireUpper: "PASSWORD_RICHIEDI_MAIUSCOLA",
  passwordRequireLower: "PASSWORD_RICHIEDI_MINUSCOLA",
  passwordRequireNumber: "PASSWORD_RICHIEDI_NUMERO",
  passwordRequireSpecial: "PASSWORD_RICHIEDI_SPECIALE",
  temporaryPasswordLength: "PASSWORD_TEMPORANEA_LUNGHEZZA",
  loginMaxAttempts: "LOGIN_TENTATIVI_MAX",
  loginLockMinutes: "LOGIN_BLOCCO_MINUTI",
  adminRecoveryEmail: "ADMIN_RECOVERY_EMAIL",
  attachmentsEnabled: "ALLEGATI_ABILITATI",
  attachmentsProvider: "ALLEGATI_PROVIDER",
  forcePlanningEnabled: "ABILITA_FORZA_PLANNING",
  completionDelayHours: "COMPLETAMENTO_AUTOMATICO_ORE",
} as const;

export const SETTING_DEFINITIONS: SettingDefinition[] = [
  {
    key: SETTING_KEYS.companyLabel,
    label: "Customer company name",
    description: "How the company is named on screen.",
    group: "ORGANIZZAZIONE",
    valueType: "TESTO",
    defaultValue: "Azienda",
  },
  {
    key: SETTING_KEYS.installerLabel,
    label: "Installer supplier name",
    description: "How the installer is named on screen.",
    group: "ORGANIZZAZIONE",
    valueType: "TESTO",
    defaultValue: "Installatore",
  },
  {
    key: SETTING_KEYS.sessionMinutes,
    label: "Session length (minutes)",
    description:
      "After this period of inactivity the user must sign in again. Recommended value: 480 (8 hours).",
    group: "SICUREZZA",
    valueType: "NUMERO",
    defaultValue: "480",
    min: 15,
    max: 10080,
  },
  {
    key: SETTING_KEYS.backupRetention,
    label: "Number of backups to keep",
    description:
      "Older backups are removed automatically after each new backup.",
    group: "BACKUP",
    valueType: "NUMERO",
    defaultValue: "10",
    min: 1,
    max: 200,
  },
  {
    key: SETTING_KEYS.upcomingHorizonDays,
    label: "Days for upcoming projects",
    description:
      "Window the dashboard uses to flag nearby work that is not ready yet.",
    group: "PIANIFICAZIONE",
    valueType: "NUMERO",
    defaultValue: "14",
    min: 1,
    max: 60,
  },
  {
    key: SETTING_KEYS.greenLightNoticeDays,
    label: "Execution confirmation notice (days, historical)",
    description:
      "Lead time used in historical KPIs for execution confirmation. It is not a visible operational state.",
    group: "PIANIFICAZIONE",
    valueType: "NUMERO",
    defaultValue: "3",
    min: 0,
    max: 30,
  },
  {
    key: SETTING_KEYS.requireGreenLightBeforeStart,
    label: "Require confirmed planning before starting the activity",
    description:
      "When on, work cannot be started without confirmed planning or Force Planning.",
    group: "PIANIFICAZIONE",
    valueType: "BOOLEANO",
    defaultValue: "true",
  },
  {
    key: SETTING_KEYS.forcePlanningEnabled,
    label: "Enable Force Planning",
    description:
      "Exceptional action for Admin / Operations Manager: confirm planning despite warnings or missing information. It does not bypass capacity conflicts. Off by default.",
    group: "PIANIFICAZIONE",
    valueType: "BOOLEANO",
    defaultValue: "false",
  },
  {
    key: SETTING_KEYS.completionDelayHours,
    label: "Automatic project completion time (hours)",
    description:
      "Hours after the end of the last active intervention (planning, return visit, snag) before the project becomes Completed. If a new intervention starts in the meantime, the clock restarts. Default: 24.",
    group: "PIANIFICAZIONE",
    valueType: "NUMERO",
    defaultValue: "24",
    min: 0,
    max: 720,
  },
  {
    key: SETTING_KEYS.passwordMinLength,
    label: "Minimum password length",
    description: "Minimum number of characters for user passwords.",
    group: "SICUREZZA",
    valueType: "NUMERO",
    defaultValue: "10",
    min: 8,
    max: 64,
  },
  {
    key: SETTING_KEYS.passwordRequireUpper,
    label: "Password: require an uppercase letter",
    description: "The password must contain at least one uppercase letter.",
    group: "SICUREZZA",
    valueType: "BOOLEANO",
    defaultValue: "true",
  },
  {
    key: SETTING_KEYS.passwordRequireLower,
    label: "Password: require a lowercase letter",
    description: "The password must contain at least one lowercase letter.",
    group: "SICUREZZA",
    valueType: "BOOLEANO",
    defaultValue: "true",
  },
  {
    key: SETTING_KEYS.passwordRequireNumber,
    label: "Password: require a number",
    description: "The password must contain at least one digit.",
    group: "SICUREZZA",
    valueType: "BOOLEANO",
    defaultValue: "true",
  },
  {
    key: SETTING_KEYS.passwordRequireSpecial,
    label: "Password: require a special character",
    description: "The password must contain at least one special character (!@#$...).",
    group: "SICUREZZA",
    valueType: "BOOLEANO",
    defaultValue: "false",
  },
  {
    key: SETTING_KEYS.temporaryPasswordLength,
    label: "Temporary password length",
    description: "Length of passwords generated by the Admin or by the emergency script.",
    group: "SICUREZZA",
    valueType: "NUMERO",
    defaultValue: "12",
    min: 10,
    max: 32,
  },
  {
    key: SETTING_KEYS.loginMaxAttempts,
    label: "Failed sign-in attempts before lockout",
    description: "After this many failures the account is locked temporarily.",
    group: "SICUREZZA",
    valueType: "NUMERO",
    defaultValue: "5",
    min: 3,
    max: 20,
  },
  {
    key: SETTING_KEYS.loginLockMinutes,
    label: "Sign-in lockout length (minutes)",
    description: "Minutes of lockout after too many failed attempts.",
    group: "SICUREZZA",
    valueType: "NUMERO",
    defaultValue: "15",
    min: 1,
    max: 1440,
  },
  {
    key: SETTING_KEYS.adminRecoveryEmail,
    label: "Secondary Admin recovery email",
    description:
      "Recovery mailbox if the Admin forgets the password. It receives the temporary password (SMTP or the local outbox).",
    group: "SICUREZZA",
    valueType: "TESTO",
    defaultValue: "",
  },
  {
    key: SETTING_KEYS.attachmentsEnabled,
    label: "Operational attachments enabled",
    description:
      "When off, the sheet shows only the notice. Files stay in the IT repository; only references are saved here.",
    group: "ALLEGATI",
    valueType: "BOOLEANO",
    defaultValue: "true",
  },
  {
    key: SETTING_KEYS.attachmentsProvider,
    label: "Attachment provider",
    description:
      "EXTERNAL_LINK = riferimento HTTPS. SHAREPOINT_DEFERRED = integrazione SharePoint non ancora configurata. NONE = funzione spenta.",
    group: "ALLEGATI",
    valueType: "TESTO",
    defaultValue: "EXTERNAL_LINK",
  },
];

export const SETTING_GROUP_LABELS: Record<string, string> = {
  ORGANIZZAZIONE: "Organisation",
  SICUREZZA: "Security and access",
  PIANIFICAZIONE: "Planning",
  BACKUP: "Backup",
  ALLEGATI: "Attachments / repository",
  GENERALE: "General",
};

export function settingDefinition(key: string): SettingDefinition | undefined {
  return SETTING_DEFINITIONS.find((definition) => definition.key === key);
}
