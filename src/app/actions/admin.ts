"use server";

/**
 * Server action riservate all'amministrazione: utenti, impostazioni,
 * backup e ripristino, notifiche personali.
 */
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireActionUser } from "@/lib/auth/guard";
import {
  generateTemporaryPassword,
  hashPassword,
} from "@/lib/auth/password";
import { formatTempPasswordMessage } from "@/lib/auth/temp-password-message";
import { ROLE_LABELS } from "@/lib/domain/labels";
import { asRole } from "@/lib/domain/coerce";
import { settingDefinition, SETTING_KEYS } from "@/lib/domain/settings";
import {
  actionOk,
  AppError,
  NotFoundError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { recordAudit } from "@/lib/services/audit";
import {
  createBackupFile,
  formatBytes,
  pruneBackups,
  restoreBackupFile,
} from "@/lib/services/backup";
import {
  adminResetUserPassword,
  cancelPasswordResetRequest,
} from "@/lib/services/password-reset";
import { invalidateSettingsCache, settings } from "@/lib/services/settings";
import {
  backupRestoreSchema,
  formToObject,
  settingSchema,
  userPasswordResetSchema,
  userSchema,
} from "@/lib/validation/schemas";

// -----------------------------------------------------------------------------
// Utenti
// -----------------------------------------------------------------------------

export async function saveUserAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("utenti.gestisci");
    const data = userSchema.parse(formToObject(formData));

    const installerRoles = [
      "INSTALLATORE",
      "INSTALLATORE_ADMIN",
      "INSTALLATORE_USER",
    ];
    if (installerRoles.includes(data.role) && !data.supplierId) {
      throw new AppError(
        "The Installer role requires a supplier.",
        { fieldErrors: { supplierId: "Supplier is required." } },
      );
    }

    const payload = {
      email: data.email.toLowerCase(),
      username: data.username,
      fullName: data.fullName,
      phone: data.phone ?? null,
      role: data.role,
      supplierId: installerRoles.includes(data.role)
        ? (data.supplierId ?? null)
        : null,
      isActive: data.isActive,
      status: data.isActive ? "ATTIVO" : "DISATTIVATO",
      notes: data.notes ?? null,
    };

    let temporaryPassword: string | null = null;

    await prisma.$transaction(async (tx) => {
      if (data.userId) {
        const existing = await tx.user.findFirst({
          where: { id: data.userId, deletedAt: null },
        });
        if (!existing) throw new NotFoundError("The user no longer exists.");

        const clash = await tx.user.findFirst({
          where: {
            id: { not: existing.id },
            OR: [{ email: payload.email }, { username: payload.username }],
          },
        });
        if (clash) {
          throw new AppError("Email or username is already used by another user.");
        }

        if (existing.id === user.id && !data.isActive) {
          throw new AppError("You cannot deactivate your own user.");
        }

        await tx.user.update({ where: { id: existing.id }, data: payload });

        await recordAudit(tx, {
          userId: user.id,
          userLabel: user.fullName,
          action: "MODIFICA_UTENTE",
          entity: "User",
          entityId: existing.id,
          entityLabel: payload.email,
          summary: `Utente aggiornato (${ROLE_LABELS[asRole(payload.role)]})`,
        });
      } else {
        const clash = await tx.user.findFirst({
          where: { OR: [{ email: payload.email }, { username: payload.username }] },
        });
        if (clash) {
          throw new AppError("Email or username is already in use.");
        }

        const tempLen = await settings.temporaryPasswordLength();
        temporaryPassword = generateTemporaryPassword(tempLen);
        const created = await tx.user.create({
          data: {
            ...payload,
            passwordHash: await hashPassword(temporaryPassword),
            mustChangePassword: true,
            createdById: user.id,
          },
        });

        await recordAudit(tx, {
          userId: user.id,
          userLabel: user.fullName,
          action: "CREAZIONE_UTENTE",
          entity: "User",
          entityId: created.id,
          entityLabel: created.email,
          summary: `Nuovo utente ${created.email} (${ROLE_LABELS[asRole(payload.role)]})`,
        });
      }
    });

    revalidatePath("/utenti");
    if (temporaryPassword) {
      return actionOk(
        formatTempPasswordMessage(temporaryPassword, payload.fullName),
      );
    }
    return actionOk("User updated.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function resetUserPasswordAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const admin = await requireActionUser("utenti.gestisci");
    const data = userPasswordResetSchema.parse(formToObject(formData));
    const requestId = String(formData.get("requestId") ?? "").trim() || null;

    const result = await adminResetUserPassword({
      adminId: admin.id,
      adminLabel: admin.fullName,
      userId: data.userId,
      requestId,
      auditAction: "PASSWORD_RESET_BY_ADMIN",
    });

    revalidatePath("/utenti");
    revalidatePath("/notifiche");
    // Prefisso riconosciuto dalla UI per mostrare il box "una sola volta".
    return actionOk(
      formatTempPasswordMessage(result.temporaryPassword, result.userFullName),
    );
  } catch (error) {
    return toActionResult(error);
  }
}

export async function cancelPasswordResetRequestAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const admin = await requireActionUser("utenti.gestisci");
    const requestId = String(formData.get("requestId") ?? "");
    if (!requestId) throw new AppError("The request is not valid.");
    await cancelPasswordResetRequest({
      adminId: admin.id,
      adminLabel: admin.fullName,
      requestId,
    });
    revalidatePath("/utenti");
    return actionOk("Request cancelled.");
  } catch (error) {
    return toActionResult(error);
  }
}

// -----------------------------------------------------------------------------
// Impostazioni
// -----------------------------------------------------------------------------

/** Valida il valore in base al tipo dichiarato nel catalogo impostazioni. */
function normalizeSettingValue(key: string, raw: string): string {
  const definition = settingDefinition(key);
  if (!definition) return raw;

  if (definition.valueType === "NUMERO") {
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) {
      throw new AppError(`${definition.label}: enter a number.`, {
        fieldErrors: { value: "Invalid value." },
      });
    }
    const min = definition.min ?? 0;
    const max = definition.max ?? Number.MAX_SAFE_INTEGER;
    if (parsed < min || parsed > max) {
      throw new AppError(
        `${definition.label}: the value must be between ${min} and ${max}.`,
        { fieldErrors: { value: "Value out of range." } },
      );
    }
    return String(parsed);
  }

  if (definition.valueType === "BOOLEANO") {
    return ["1", "true", "si", "vero", "on"].includes(raw.trim().toLowerCase())
      ? "true"
      : "false";
  }

  const text = raw.trim();
  if (text.length === 0) {
    throw new AppError(`${definition.label}: the value cannot be empty.`, {
      fieldErrors: { value: "This field is required." },
    });
  }
  return text;
}

export async function updateSettingAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("impostazioni.gestisci");
    const data = settingSchema.parse(formToObject(formData));

    const setting = await prisma.appSetting.findUnique({ where: { key: data.key } });
    if (!setting) throw new NotFoundError("Setting not found.");

    const value = normalizeSettingValue(data.key, data.value);

    await prisma.$transaction(async (tx) => {
      await tx.appSetting.update({
        where: { key: data.key },
        data: { value, updatedById: user.id },
      });
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "MODIFICA_IMPOSTAZIONE",
        entity: "AppSetting",
        entityId: setting.id,
        entityLabel: setting.label,
        summary: `${setting.label}: "${setting.value}" -> "${value}"`,
      });
    });

    invalidateSettingsCache();
    revalidatePath("/impostazioni", "layout");
    return actionOk("Setting saved.");
  } catch (error) {
    return toActionResult(error);
  }
}

/** Toggle Forza Planning: Admin e Operations Manager. */
export async function updateForcePlanningSettingAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("force_planning.configura");
    const raw = String(formData.get("value") ?? "false");
    const value = ["1", "true", "si", "vero", "on"].includes(raw.trim().toLowerCase())
      ? "true"
      : "false";
    const definition = settingDefinition(SETTING_KEYS.forcePlanningEnabled);
    if (!definition) {
      throw new AppError("Force planning setting was not found in the catalogue.");
    }

    await prisma.$transaction(async (tx) => {
      const setting = await tx.appSetting.upsert({
        where: { key: SETTING_KEYS.forcePlanningEnabled },
        update: { value, updatedById: user.id },
        create: {
          key: definition.key,
          value,
          label: definition.label,
          description: definition.description,
          group: definition.group,
          valueType: definition.valueType,
          updatedById: user.id,
        },
      });
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "MODIFICA_IMPOSTAZIONE",
        entity: "AppSetting",
        entityId: setting.id,
        entityLabel: definition.label,
        summary: `${definition.label}: ${value === "true" ? "abilitato" : "disabilitato"}`,
      });
    });

    invalidateSettingsCache();
    revalidatePath("/impostazioni", "layout");
    revalidatePath("/planning");
    return actionOk(
      value === "true"
        ? "Force planning enabled. It appears only for authorised roles."
        : "Force planning disabled.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}

// -----------------------------------------------------------------------------
// Backup
// -----------------------------------------------------------------------------

export async function createBackupAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("backup.gestisci");
    const note = String(formData.get("note") ?? "").slice(0, 150);

    const result = await createBackupFile();

    const secondaryStatus =
      result.secondary.status === "OK"
        ? "OK"
        : result.secondary.status === "FAILED"
          ? "FAILED"
          : "SKIPPED";

    await prisma.backupRecord.create({
      data: {
        fileName: result.fileName,
        filePath: result.filePath,
        sizeBytes: result.sizeBytes,
        status: "COMPLETATO",
        kind: "MANUALE",
        note: note || null,
        sha256: result.sha256,
        secondaryPath:
          result.secondary.status === "OK" || result.secondary.status === "FAILED"
            ? result.secondary.secondaryPath
            : null,
        secondaryStatus,
        secondaryError:
          result.secondary.status === "FAILED" ? result.secondary.error : null,
        secondaryCopiedAt:
          result.secondary.status === "OK" ? result.secondary.copiedAt : null,
        createdById: user.id,
        createdByLabel: user.fullName,
      },
    });

    const removed = await pruneBackups(await settings.backupRetention());

    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: "BACKUP_CREATO",
      entity: "BackupRecord",
      entityLabel: result.fileName,
      summary: `Backup creato (${formatBytes(result.sizeBytes)})`,
      details: {
        copieRimosse: removed,
        sha256: result.sha256,
        secondary: result.secondary.status,
      },
    });

    revalidatePath("/backup");
    let message = `Backup created: ${result.fileName} (${formatBytes(result.sizeBytes)}).`;
    if (result.secondary.status === "OK") {
      message += " Secondary copy OK.";
    } else if (result.secondary.status === "FAILED") {
      message += ` Attention: the secondary copy failed (${result.secondary.error}).`;
    }
    return actionOk(message);
  } catch (error) {
    // L'errore viene registrato anche come backup non riuscito.
    const message = error instanceof Error ? error.message : "Errore sconosciuto";
    await prisma.backupRecord
      .create({
        data: {
          fileName: "-",
          filePath: "-",
          status: "ERRORE",
          kind: "MANUALE",
          errorMessage: message.slice(0, 300),
          createdByLabel: "Sistema",
        },
      })
      .catch(() => undefined);
    revalidatePath("/backup");
    return toActionResult(error);
  }
}

export async function restoreBackupAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("backup.gestisci");
    const data = backupRestoreSchema.parse(formToObject(formData));

    // Doppia conferma: casella di spunta nel modulo e conferma del browser.
    if (formData.get("confirm") !== "si") {
      throw new AppError(
        "Tick the confirmation box before restoring.",
      );
    }

    const result = await restoreBackupFile(data.backupId);

    await prisma.backupRecord
      .update({
        where: { id: data.backupId },
        data: { restoredAt: new Date() },
      })
      .catch(() => undefined);

    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: "BACKUP_RIPRISTINATO",
      entity: "BackupRecord",
      entityId: data.backupId,
      summary: "Database ripristinato da backup",
      details: { copiaDiSicurezza: result.safetyCopy },
    }).catch(() => undefined);

    revalidatePath("/backup");
    revalidatePath("/dashboard");
    return actionOk(
      "Restore completed. A safety copy of the previous state was also created. Ask every user to reload the page.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}

// -----------------------------------------------------------------------------
// Notifiche personali
// -----------------------------------------------------------------------------

export async function markNotificationReadAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("notifiche.proprie");
    const notificationId = String(formData.get("notificationId") ?? "");

    await prisma.notification.updateMany({
      where: { id: notificationId, userId: user.id },
      data: { isRead: true, readAt: new Date() },
    });

    revalidatePath("/notifiche");
    revalidatePath("/dashboard");
    return actionOk("Notification marked as read.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function markAllNotificationsReadAction(
  _state: ActionResult | null,
  _formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("notifiche.proprie");

    const result = await prisma.notification.updateMany({
      where: { userId: user.id, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    revalidatePath("/notifiche");
    revalidatePath("/dashboard");
    return actionOk(
      result.count > 0
        ? `${result.count} notifications marked as read.`
        : "No notifications to read.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}
