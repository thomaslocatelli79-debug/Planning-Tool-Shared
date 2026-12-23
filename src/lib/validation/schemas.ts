/**
 * Validazioni centralizzate con Zod.
 * Ogni server action valida qui i dati ricevuti dal browser: la UI non e' mai
 * considerata affidabile.
 */
import { z } from "zod";
import {
  ACTIVITY_UPDATE_TYPES,
  AVAILABILITY_STATUSES,
  COMPLEXITIES,
  FINAL_OUTCOMES,
  HANDLING_COMPLEXITIES,
  INSTALLATION_TYPES,
  ISSUE_CATEGORIES,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  LIFT_STATUSES,
  LIFT_TYPES,
  MACRO_AREAS,
  PRIORITIES,
  PROJECT_STATUSES,
  READINESS_STATES,
  RESPONSIBILITIES,
  ROLES,
  SITE_TYPES,
  WORK_AREAS,
} from "@/lib/domain/enums";

/** Lunghezza massima delle note brevi previste dalle regole di semplicita'. */
export const SHORT_NOTE_MAX = 150;

const emptyToNull = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? null : value;

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export const requiredText = (max: number, label: string) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label}: maximum ${max} characters.`);

/** Same rules as requiredText, with English messages for Suppliers and Crews. */
const requiredTextEn = (max: number, label: string) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label}: maximum ${max} characters.`);

/** Scelta obbligatoria (radio/select): evita il messaggio Zod inglese su undefined. */
export const requiredChoice = (label: string) =>
  z
    .string({ error: `${label} is required.` })
    .min(1, `${label} is required.`);

export const optionalText = (max: number) =>
  z.preprocess(
    emptyToNull,
    z
      .string()
      .trim()
      .max(max, `Maximum ${max} characters.`)
      .nullable()
      .optional(),
  );

export const optionalDate = z.preprocess(
  emptyToNull,
  z.coerce.date({ error: "Invalid date." }).nullable().optional(),
);

export const requiredDate = z.coerce.date({ error: "Date is required." });

export const optionalInt = (max = 100_000) =>
  z.preprocess(
    emptyToNull,
    z.coerce
      .number()
      .int("Inserisci un numero intero.")
      .min(0, "The value cannot be negative.")
      .max(max)
      .nullable()
      .optional(),
  );

export const optionalFloat = (max = 100_000) =>
  z.preprocess(
    emptyToNull,
    z.coerce
      .number()
      .min(0, "The value cannot be negative.")
      .max(max)
      .nullable()
      .optional(),
  );

export const checkbox = z.preprocess(
  (value) => value === "on" || value === "true" || value === true || value === "1",
  z.boolean(),
);

export const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(emptyToNull, z.enum(values).nullable().optional());

const provinceSchema = z
  .string()
  .trim()
  .length(2, "The province must be 2 letters (for example MI).")
  .transform((value) => value.toUpperCase());

// -----------------------------------------------------------------------------
// Autenticazione
// -----------------------------------------------------------------------------

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Username or email is required.")
    .max(120, "Username or email: maximum 120 characters."),
  password: z.string().min(1, "Password is required.").max(200),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter the current password.").max(200),
    newPassword: z.string().min(1, "Enter the new password.").max(200),
    confirmPassword: z.string().min(1, "Repeat the new password.").max(200),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "The two passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "The new password must be different from the current one.",
    path: ["newPassword"],
  });

// -----------------------------------------------------------------------------
// Commessa
// -----------------------------------------------------------------------------

/** Required text for the Projects forms. The shared helper stays unchanged. */
const projectField = (max: number, label: string) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label}: maximum ${max} characters.`);

export const projectSchema = z.object({
  code: projectField(30, "Project code")
    .transform((value) => value.toUpperCase())
    .refine((value) => /^[A-Z0-9\-_/]+$/.test(value), {
      message: "Use only letters, numbers and the symbols - _ /",
    }),
  title: projectField(120, "Title"),
  customerName: projectField(120, "Customer"),
  siteAddress: projectField(180, "Site address"),
  zipCode: optionalText(10),
  city: projectField(80, "City"),
  province: provinceSchema,
  region: projectField(60, "Region"),
  macroArea: z.enum(MACRO_AREAS),
  latitude: z.preprocess(
    emptyToNull,
    z.coerce.number().min(-90).max(90).nullable().optional(),
  ),
  longitude: z.preprocess(
    emptyToNull,
    z.coerce.number().min(-180).max(180).nullable().optional(),
  ),
  contactName: optionalText(90),
  contactPhone: optionalText(40),
  contactEmail: z.preprocess(
    emptyToNull,
    z.string().trim().email("Enter a valid email address.").nullable().optional(),
  ),
  plannerId: optionalText(40),
  supplierId: optionalText(40),
  priority: z.enum(PRIORITIES),
  customerTargetDate: optionalDate,
  earliestDate: optionalDate,
  latestDate: optionalDate,
  hasContractConstraint: checkbox,
  description: optionalText(400),
  externalLink: z.preprocess(
    emptyToNull,
    z
      .string()
      .trim()
      .url("The link must start with http:// or https://")
      .max(400)
      .nullable()
      .optional(),
  ),
  version: z.preprocess(emptyToUndefined, z.coerce.number().int().optional()),
});

export const projectStatusSchema = z.object({
  projectId: projectField(40, "Project"),
  status: z.enum(PROJECT_STATUSES),
  reason: optionalText(SHORT_NOTE_MAX),
});

export const deleteProjectSchema = z.object({
  projectId: projectField(40, "Project"),
});

export const technicalDataSchema = z.object({
  projectId: requiredText(40, "The project"),
  totalProducts: optionalInt(10_000),
  mainProductType: optionalText(80),
  quantitiesNote: optionalText(SHORT_NOTE_MAX),
  dimensionsNote: optionalText(SHORT_NOTE_MAX),
  handlingComplexity: optionalEnum(HANDLING_COMPLEXITIES),
  installationType: optionalEnum(INSTALLATION_TYPES),
  technicalDefinitionType: optionalText(40),
  activitiesOtherText: optionalText(SHORT_NOTE_MAX),
  dismantlingRequired: checkbox,
  electricalConnections: checkbox,
  wiringInterlocks: checkbox,
  testingRequired: checkbox,
  workAtHeight: checkbox,
  heightMeters: optionalFloat(200),
  workArea: optionalEnum(WORK_AREAS),
  siteType: optionalEnum(SITE_TYPES),
  specialEnvironment: checkbox,
  specialEnvironmentNote: optionalText(SHORT_NOTE_MAX),
  allowedHours: optionalText(80),
  nightWork: checkbox,
  weekendWork: checkbox,
  suggestedTechnicians: optionalInt(50),
  suggestedDurationDays: optionalFloat(365),
  agreedDurationDays: optionalFloat(365),
  specialSkills: optionalText(160),
  technicalNotes: optionalText(400),
});

export const productLineSchema = z.object({
  projectId: requiredText(40, "The project"),
  category: requiredText(80, "The category"),
  description: optionalText(SHORT_NOTE_MAX),
  quantity: z.coerce.number().int().min(1, "The minimum quantity is 1.").max(10_000),
  width: optionalFloat(100_000),
  height: optionalFloat(100_000),
  unit: requiredText(10, "The unit"),
  complexity: z.enum(COMPLEXITIES),
  estimatedDays: optionalFloat(365),
});

export const productLineDeleteSchema = z.object({
  projectId: requiredText(40, "The project"),
  lineId: requiredText(40, "The line"),
});

// -----------------------------------------------------------------------------
// Readiness e mezzi
// -----------------------------------------------------------------------------

export const readinessUpdateSchema = z.object({
  projectId: requiredText(40, "The project"),
  itemId: requiredText(40, "The item"),
  state: z.enum(READINESS_STATES),
  responsibility: z.enum(RESPONSIBILITIES).optional(),
  ownerName: optionalText(90),
  dueDate: optionalDate,
  note: optionalText(SHORT_NOTE_MAX),
});

export const readinessQuickSchema = z.object({
  projectId: requiredText(40, "The project"),
  itemId: requiredText(40, "The item"),
  state: z.enum(READINESS_STATES),
});

export const customerContactSchema = z.object({
  projectId: projectField(40, "Project"),
  agreedDate: optionalDate,
  note: optionalText(SHORT_NOTE_MAX),
  outcome: z.enum(["CONTATTATO", "NON_RAGGIUNGIBILE", "DATA_CONCORDATA"]),
});

export const liftSchema = z.object({
  projectId: requiredText(40, "The project"),
  liftId: optionalText(40),
  required: checkbox,
  type: z.enum(LIFT_TYPES),
  quantity: z.coerce.number().int().min(1).max(50),
  capacity: optionalText(60),
  heightRequired: optionalText(60),
  responsibility: z.enum(RESPONSIBILITIES),
  providerName: optionalText(120),
  scheduledAt: optionalDate,
  status: z.enum(LIFT_STATUSES),
  confirmationNumber: optionalText(60),
  contactName: optionalText(90),
  contactPhone: optionalText(40),
  notes: optionalText(SHORT_NOTE_MAX),
  isBlocking: checkbox,
});

// -----------------------------------------------------------------------------
// Pianificazione
// -----------------------------------------------------------------------------

export const proposalSchema = z
  .object({
    projectId: requiredText(40, "The project"),
    teamId: optionalText(40),
    startDate: requiredDate,
    endDate: requiredDate,
    technicians: optionalInt(50),
    durationDays: optionalFloat(365),
    note: optionalText(SHORT_NOTE_MAX),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "The end date cannot be before the start date.",
    path: ["endDate"],
  });

export const counterProposalSchema = z
  .object({
    projectId: requiredText(40, "The project"),
    proposalId: requiredText(40, "The proposal"),
    teamId: requiredText(40, "The crew"),
    startDate: requiredDate,
    endDate: requiredDate,
    technicians: z.coerce.number().int().min(1, "Enter at least one technician.").max(50),
    durationDays: z.coerce.number().min(0.5, "Enter the duration.").max(365),
    motivation: requiredText(300, "The reason"),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "The end date cannot be before the start date.",
    path: ["endDate"],
  });

export const proposalResponseSchema = z.object({
  projectId: requiredText(40, "The project"),
  proposalId: requiredText(40, "The proposal"),
  decision: z.enum(["ACCETTA", "RIFIUTA", "RICHIEDI_INFORMAZIONI", "INDISPONIBILE"]),
  teamId: optionalText(40),
  technicians: optionalInt(50),
  durationDays: optionalFloat(365),
  note: optionalText(300),
});

export const counterEvaluationSchema = z.object({
  projectId: requiredText(40, "The project"),
  proposalId: requiredText(40, "The counterproposal"),
  decision: z.enum(["ACCETTA", "RIFIUTA"]),
  note: optionalText(300),
});

export const assignmentSchema = z
  .object({
    projectId: requiredText(40, "The project"),
    teamId: requiredText(40, "The crew"),
    startDate: requiredDate,
    endDate: requiredDate,
    technicians: z.coerce.number().int().min(1, "Enter at least one technician.").max(50),
    durationDays: z.coerce.number().min(0.5, "Enter the duration in days.").max(365),
    note: optionalText(SHORT_NOTE_MAX),
    overrideReason: optionalText(300),
    expectedVersion: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().optional(),
    ),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "The end date cannot be before the start date.",
    path: ["endDate"],
  });

export const greenLightSchema = z.object({
  projectId: requiredText(40, "The project"),
  force: checkbox,
  reason: optionalText(300),
});

export const forcePlanningSchema = z.object({
  projectId: requiredText(40, "The project"),
  reason: requiredText(300, "The reason"),
  assignmentId: optionalText(40),
});

export const installerAvailabilitySchema = z.object({
  teamId: requiredTextEn(40, "The crew"),
  weekKey: optionalText(20),
  startDate: requiredDate,
  endDate: requiredDate,
  action: z.enum(["ATTIVA", "INDISPONIBILE", "DISATTIVA"]),
  confirmImpact: z.string().optional(),
  reason: optionalText(SHORT_NOTE_MAX),
});

export const activityUpdateSchema = z.object({
  projectId: requiredText(40, "The project"),
  type: z.enum(ACTIVITY_UPDATE_TYPES),
  note: optionalText(SHORT_NOTE_MAX),
  technicians: optionalInt(50),
  progressPercent: optionalInt(100),
});

export const completionSchema = z.object({
  projectId: requiredText(40, "The project"),
  actualEnd: requiredDate,
  actualDays: z.coerce.number().min(0.5, "Enter the actual days.").max(365),
  actualTechnicians: z.coerce.number().int().min(1).max(50),
  finalOutcome: z.enum(FINAL_OUTCOMES),
  finalNote: optionalText(300),
});

// -----------------------------------------------------------------------------
// Fornitori
// -----------------------------------------------------------------------------

export const supplierSchema = z.object({
  supplierId: optionalText(40),
  code: requiredTextEn(20, "The supplier code").transform((v) =>
    v.toUpperCase().replace(/\s+/g, ""),
  ),
  name: requiredTextEn(120, "The supplier name"),
  city: optionalText(80),
  province: z.preprocess(
    emptyToUndefined,
    z.string().trim().toUpperCase().length(2).optional(),
  ),
  contactName: optionalText(90),
  phone: optionalText(40),
  email: optionalText(120),
  notes: optionalText(SHORT_NOTE_MAX),
  defaultTechniciansPerTeam: z.coerce
    .number()
    .int()
    .min(1, "At least one technician.")
    .max(50)
    .default(2),
  isActive: checkbox,
  /** Se spuntato in creazione, genera anche la prima squadra. */
  createFirstTeam: checkbox,
  teamCode: optionalText(20),
  teamName: optionalText(80),
  leadName: optionalText(90),
});

// -----------------------------------------------------------------------------
// Squadre e disponibilita'
// -----------------------------------------------------------------------------

export const teamSchema = z
  .object({
    teamId: optionalText(40),
    code: requiredTextEn(20, "The crew code").transform((v) => v.toUpperCase()),
    name: requiredTextEn(80, "The crew name"),
    /** ID fornitore esistente, oppure "__new__" per crearne uno insieme alla squadra. */
    supplierId: z.preprocess(
      emptyToUndefined,
      z.string().trim().min(1).max(40).optional(),
    ),
    newSupplierCode: optionalText(20),
    newSupplierName: optionalText(120),
    defaultTechnicians: z.coerce.number().int().min(1, "At least one technician.").max(50),
    leadName: requiredTextEn(90, "The crew lead"),
    phone: optionalText(40),
    baseCity: requiredTextEn(80, "The base city"),
    province: z
      .string()
      .trim()
      .length(2, "The province must be 2 letters (e.g. MI).")
      .transform((value) => value.toUpperCase()),
    region: requiredTextEn(60, "The region"),
    macroArea: z.enum(MACRO_AREAS),
    skills: optionalText(300),
    productTypes: optionalText(300),
    notes: optionalText(SHORT_NOTE_MAX),
    isActive: checkbox,
    deactivationReason: optionalText(SHORT_NOTE_MAX),
  })
  .superRefine((data, ctx) => {
    const creatingNew = data.supplierId === "__new__" || !data.supplierId;
    if (data.teamId) {
      if (!data.supplierId || data.supplierId === "__new__") {
        ctx.addIssue({
          code: "custom",
          path: ["supplierId"],
          message: "The supplier is required.",
        });
      }
      return;
    }
    if (creatingNew) {
      if (!data.newSupplierCode?.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["newSupplierCode"],
          message: "The supplier code is required.",
        });
      }
      if (!data.newSupplierName?.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["newSupplierName"],
          message: "The supplier name is required.",
        });
      }
    } else if (!data.supplierId) {
      ctx.addIssue({
        code: "custom",
        path: ["supplierId"],
        message: "The supplier is required.",
      });
    }
  });

export const availabilityRowSchema = z
  .object({
    teamId: requiredTextEn(40, "The crew"),
    weekKey: requiredTextEn(12, "The week"),
    startDate: requiredDate,
    endDate: requiredDate,
    status: z.enum(AVAILABILITY_STATUSES),
    technicians: z.coerce.number().int().min(0).max(50),
    returnDate: optionalDate,
    preferredArea: optionalText(80),
    reason: optionalText(SHORT_NOTE_MAX),
    departureLocation: optionalText(80),
    notes: optionalText(SHORT_NOTE_MAX),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "The period is not valid.",
    path: ["endDate"],
  });

// -----------------------------------------------------------------------------
// Problemi, commenti
// -----------------------------------------------------------------------------

export const issueSchema = z.object({
  projectId: requiredText(40, "The project"),
  teamId: optionalText(40),
  category: z.enum(ISSUE_CATEGORIES),
  severity: z.enum(ISSUE_SEVERITIES),
  description: requiredText(600, "The description"),
  occurredAt: optionalDate,
  responsibility: z.enum(RESPONSIBILITIES),
  ownerName: optionalText(90),
  requiredAction: optionalText(300),
  dueDate: optionalDate,
  impactsPlanning: checkbox,
  proposedNewDate: optionalDate,
});

export const issueUpdateSchema = z.object({
  issueId: requiredText(40, "The issue"),
  status: z.enum(ISSUE_STATUSES),
  resolutionCategory: optionalText(60),
  resolutionNote: optionalText(300),
  ownerName: optionalText(90),
  dueDate: optionalDate,
});

export const commentSchema = z.object({
  projectId: requiredText(40, "The project"),
  body: requiredText(600, "The comment"),
  visibility: z
    .enum(["INTERNO_AZIENDA", "CONDIVISO_FORNITORE"])
    .default("CONDIVISO_FORNITORE"),
});

// -----------------------------------------------------------------------------
// Utenti, impostazioni, backup
// -----------------------------------------------------------------------------

export const userSchema = z.object({
  userId: optionalText(40),
  email: z.string().trim().email("The email address is not valid.").max(160),
  username: requiredTextEn(60, "The username")
    .transform((value) => value.toLowerCase())
    .refine((value) => /^[a-z0-9._-]+$/.test(value), {
      message: "Use only lower-case letters, numbers, dots and hyphens.",
    }),
  fullName: requiredTextEn(90, "The full name"),
  phone: optionalText(40),
  role: z.enum(ROLES),
  supplierId: optionalText(40),
  isActive: checkbox,
  notes: optionalText(SHORT_NOTE_MAX),
});

export const userPasswordResetSchema = z.object({
  userId: requiredTextEn(40, "The user"),
});

export const settingSchema = z.object({
  key: requiredTextEn(60, "The key"),
  value: z.string().trim().max(400),
});

export const backupRestoreSchema = z.object({
  backupId: requiredTextEn(40, "The backup"),
  confirmation: z.literal("RIPRISTINA", {
    error: "Type RIPRISTINA to confirm.",
  }),
});

export const duplicateProjectSchema = z.object({
  projectId: projectField(40, "Project"),
  code: projectField(30, "New project code").transform((v) => v.toUpperCase()),
  includePlanning: checkbox,
});

export const moveAssignmentSchema = z
  .object({
    projectId: requiredText(40, "The project"),
    teamId: requiredText(40, "The crew"),
    startDate: requiredDate,
    endDate: requiredDate,
    reason: optionalText(SHORT_NOTE_MAX),
    overrideReason: optionalText(300),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "The period is not valid.",
    path: ["endDate"],
  });

export const changePlanningSchema = z
  .object({
    projectId: z
      .string({ error: "The project is required." })
      .trim()
      .max(80, "Project: maximum 80 characters.")
      .optional()
      .default(""),
    teamId: requiredText(40, "The crew"),
    startDate: requiredDate,
    endDate: requiredDate.optional(),
    durationDays: z.coerce.number().min(0.5).max(365).optional(),
    technicians: z.coerce.number().int().min(0).max(50).optional(),
    reasonCode: requiredText(60, "The cause"),
    reasonOther: optionalText(SHORT_NOTE_MAX),
    note: optionalText(SHORT_NOTE_MAX),
    existingIssueId: optionalText(40),
    resolutionCategory: optionalText(60),
    resolutionNote: optionalText(300),
    overrideReason: optionalText(300),
    assignmentId: optionalText(40),
    targetType: z
      .enum(["MAIN_ASSIGNMENT", "RETURN", "SNAG", "CAPACITY_BLOCK"])
      .optional()
      .default("MAIN_ASSIGNMENT"),
    targetId: optionalText(80),
    allocationMode: z
      .enum(["MOVE", "ADD_RESOURCE", "SAME_DAY_MERGE"])
      .optional()
      .default("MOVE"),
    authorizeSameDayMerge: z.string().optional(),
    syncScope: z.enum(["CURRENT", "ALL", "SELECTED"]).optional(),
    syncAssignmentIds: optionalText(2000),
  })
  .refine(
    (data) =>
      data.endDate != null || data.durationDays != null,
    {
      message: "Enter an end date or a duration.",
      path: ["endDate"],
    },
  )
  .refine(
    (data) =>
      data.targetType === "CAPACITY_BLOCK" || Boolean(data.projectId?.trim()),
    {
      message: "The project is required.",
      path: ["projectId"],
    },
  )
  .refine(
    (data) =>
      data.targetType === "MAIN_ASSIGNMENT" ||
      Boolean(data.targetId && data.targetId.trim()),
    {
      message: "Select the planning item to move.",
      path: ["targetId"],
    },
  );

export const previewReplanningSchema = z.object({
  projectId: z.string().trim().max(80).optional().default(""),
  teamId: requiredText(40, "The crew"),
  startDate: requiredDate,
  endDate: requiredDate.optional(),
  durationDays: z.coerce.number().min(0.5).max(365).optional(),
  technicians: z.coerce.number().int().min(0).max(50).optional(),
  targetType: z
    .enum(["MAIN_ASSIGNMENT", "RETURN", "SNAG", "CAPACITY_BLOCK"])
    .optional()
    .default("MAIN_ASSIGNMENT"),
  targetId: optionalText(80),
});

export const removePlanningSchema = z.object({
  projectId: requiredText(40, "The project"),
  assignmentId: optionalText(40),
  reasonCode: requiredText(60, "The reason"),
  note: optionalText(SHORT_NOTE_MAX),
});

export const attachmentReferenceSchema = z.object({
  projectId: requiredText(40, "The project"),
  category: requiredText(40, "The category"),
  displayName: requiredText(180, "The file name"),
  externalUrl: requiredText(2000, "The link"),
  visibility: z.enum(["INTERNO", "CONDIVISIBILE_INSTALLATORE"]),
  note: optionalText(SHORT_NOTE_MAX),
});

export const attachmentIdSchema = z.object({
  attachmentId: requiredText(40, "The attachment"),
});

/** Converte un FormData in oggetto semplice per la validazione Zod. */
export function formToObject(formData: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") result[key] = value;
  }
  return result;
}
