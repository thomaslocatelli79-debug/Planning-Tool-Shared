"use server";

/**
 * Server action di autenticazione: accesso, uscita e cambio password.
 * Le password non vengono mai registrate nei log ne' restituite al client.
 */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  checkPasswordStrength,
  hashPassword,
  verifyPassword,
} from "@/lib/auth/password";
import { checkLoginRateLimit, recordLoginAttempt } from "@/lib/auth/rate-limit";
import {
  createSession,
  destroyCurrentSession,
  purgeExpiredSessions,
  revokeUserSessions,
} from "@/lib/auth/session";
import { getCurrentUser } from "@/lib/auth/guard";
import { recordAudit } from "@/lib/services/audit";
import {
  GENERIC_RESET_MESSAGE,
  requestPasswordReset,
} from "@/lib/services/password-reset";
import { settings } from "@/lib/services/settings";
import {
  actionFail,
  actionOk,
  AppError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { getRequestIp, getUserAgent } from "@/lib/request";
import { assertSupplierActive } from "@/lib/security/scope";
import { changePasswordSchema, formToObject, loginSchema } from "@/lib/validation/schemas";

const GENERIC_LOGIN_ERROR =
  "The username or password is incorrect. Check the details and try again.";

export async function loginAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  let target: string | null = null;

  try {
    const data = loginSchema.parse(formToObject(formData));
    const identifier = data.identifier.trim().toLowerCase();
    const ip = await getRequestIp();

    const limit = await checkLoginRateLimit(identifier, ip);
    if (limit.blocked) {
      await recordLoginAttempt({
        identifier,
        ip,
        success: false,
        reason: "BLOCCO_TEMPORANEO",
      });
      throw new AppError(
        `Too many failed attempts. Try again in ${limit.retryAfterMinutes} minutes, or ask an administrator to reset the password.`,
        { code: "BLOCCO_TEMPORANEO" },
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        deletedAt: null,
        OR: [{ email: identifier }, { username: identifier }],
      },
    });

    if (!user) {
      await recordLoginAttempt({ identifier, ip, success: false, reason: "UTENTE_INESISTENTE" });
      throw new AppError(GENERIC_LOGIN_ERROR, { code: "CREDENZIALI" });
    }

    if (!user.isActive) {
      await recordLoginAttempt({ identifier, ip, success: false, reason: "UTENTE_DISATTIVATO" });
      throw new AppError(
        "This user is not enabled. Contact an administrator.",
        { code: "UTENTE_DISATTIVATO" },
      );
    }

    try {
      await assertSupplierActive(user.supplierId);
    } catch {
      await recordLoginAttempt({
        identifier,
        ip,
        success: false,
        reason: "FORNITORE_DISATTIVATO",
      });
      throw new AppError(
        "The linked supplier is not active. Contact an administrator.",
        { code: "FORNITORE_DISATTIVATO" },
      );
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      const minutes = Math.max(
        1,
        Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000),
      );
      await recordLoginAttempt({ identifier, ip, success: false, reason: "ACCOUNT_BLOCCATO" });
      throw new AppError(
        `Sign-in is temporarily locked. Try again in ${minutes} minutes.`,
        { code: "ACCOUNT_BLOCCATO" },
      );
    }

    const valid = await verifyPassword(data.password, user.passwordHash);

    if (!valid) {
      const [maxAttempts, lockMinutes] = await Promise.all([
        settings.loginMaxAttempts(),
        settings.loginLockMinutes(),
      ]);
      const attempts = user.failedLoginAttempts + 1;
      const shouldLock = attempts >= maxAttempts;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: attempts,
          lockedUntil: shouldLock
            ? new Date(Date.now() + lockMinutes * 60_000)
            : null,
        },
      });
      await recordLoginAttempt({ identifier, ip, success: false, reason: "PASSWORD_ERRATA" });
      throw new AppError(
        shouldLock
          ? `Incorrect password. For security, sign-in is locked for ${lockMinutes} minutes.`
          : GENERIC_LOGIN_ERROR,
        { code: "CREDENZIALI" },
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    await recordLoginAttempt({ identifier, ip, success: true });
    await purgeExpiredSessions();
    await createSession({
      userId: user.id,
      ip,
      userAgent: await getUserAgent(),
    });

    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: "ACCESSO",
      entity: "User",
      entityId: user.id,
      entityLabel: user.email,
      summary: "Signed in",
      ip,
    });

    target = user.mustChangePassword ? "/cambio-password" : "/planning";
  } catch (error) {
    return toActionResult(error);
  }

  if (target) redirect(target);
  return actionOk("Signed in.");
}

export async function logoutAction(): Promise<void> {
  const user = await getCurrentUser();
  if (user) {
    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: "USCITA",
      entity: "User",
      entityId: user.id,
      summary: "Signed out",
      ip: await getRequestIp(),
    });
  }
  await destroyCurrentSession();
  redirect("/login");
}

export async function changePasswordAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  let done = false;

  try {
    const user = await getCurrentUser();
    if (!user) throw new AppError("Your session has expired. Sign in again.");

    const data = changePasswordSchema.parse(formToObject(formData));

    const record = await prisma.user.findUnique({ where: { id: user.id } });
    if (!record) throw new AppError("User not found.");

    const valid = await verifyPassword(data.currentPassword, record.passwordHash);
    if (!valid) {
      return actionFail("The current password is incorrect.", {
        fieldErrors: { currentPassword: "The current password is incorrect." },
      });
    }

    if (data.newPassword === data.currentPassword) {
      return actionFail(
        "The new password cannot match the temporary or current password.",
        {
          fieldErrors: {
            newPassword:
              "Choose a password different from the temporary or current one.",
          },
        },
      );
    }

    const policy = await settings.passwordPolicy();
    const strength = checkPasswordStrength(data.newPassword, policy);
    if (!strength.ok) {
      return actionFail(strength.message, {
        fieldErrors: { newPassword: strength.message },
      });
    }

    const passwordHash = await hashPassword(data.newPassword);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          mustChangePassword: false,
          passwordUpdatedAt: new Date(),
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "PASSWORD_CHANGED",
        entity: "User",
        entityId: user.id,
        summary: "Personal password updated",
      });
    });

    // Le altre sessioni aperte vengono chiuse; quella corrente resta valida.
    await revokeUserSessions(user.id);
    await createSession({
      userId: user.id,
      ip: await getRequestIp(),
      userAgent: await getUserAgent(),
    });

    done = true;
  } catch (error) {
    return toActionResult(error);
  }

  if (done) {
    revalidatePath("/planning");
    revalidatePath("/dashboard");
    redirect("/planning");
  }
  return actionOk("Password updated.");
}

const forgotSchema = z.object({
  identifier: z.string().min(1).max(160),
});

/** Richiesta password dimenticata: risposta sempre generica (no enumerazione). */
export async function forgotPasswordAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const data = forgotSchema.parse(formToObject(formData));
    const result = await requestPasswordReset({
      identifier: data.identifier,
      ip: await getRequestIp(),
    });
    return actionOk(result.message);
  } catch {
    // Anche in caso di errore di validazione, messaggio generico.
    return actionOk(GENERIC_RESET_MESSAGE);
  }
}
