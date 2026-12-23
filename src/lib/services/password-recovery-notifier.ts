/**
 * Notifica recupero password: in-app + e-mail secondaria Admin (SMTP o outbox).
 * La casella di recupero e' quella in Impostazioni (DB) con fallback a .env —
 * niente indirizzi personali hardcoded.
 */
import type { Prisma } from "@prisma/client";
import { notifyRoles } from "@/lib/services/notifications";
import {
  isSmtpConfigured,
  sendAdminRecoveryPasswordEmail,
  sendMail,
} from "@/lib/services/mailer";
import { settings } from "@/lib/services/settings";
import { PRODUCT_NAME } from "@/lib/domain/product-branding";

export type PasswordRecoveryNotifyPayload = {
  requestId: string;
  userFullName: string;
  userEmail: string;
  link?: string;
  temporaryPassword?: string;
  isAdminAccount?: boolean;
};

export interface PasswordRecoveryNotifier {
  readonly channel: "IN_APP" | "EMAIL";
  notifyAdminsOfResetRequest(
    client: Prisma.TransactionClient,
    payload: PasswordRecoveryNotifyPayload,
  ): Promise<void>;
}

/** Notifica interna agli Admin attivi (default produzione LAN). */
export class InAppNotifier implements PasswordRecoveryNotifier {
  readonly channel = "IN_APP" as const;

  async notifyAdminsOfResetRequest(
    client: Prisma.TransactionClient,
    payload: PasswordRecoveryNotifyPayload,
  ): Promise<void> {
    await notifyRoles(client, {
      roles: ["ADMIN"],
      payload: {
        type: "PASSWORD_RESET_REQUESTED",
        title: "Richiesta reimpostazione password",
        body: `${payload.userFullName} (${payload.userEmail})`,
        severity: "AVVISO",
        category: "AZIONE_RICHIESTA",
        priority: "ALTA",
        link: payload.link ?? "/utenti#password-requests",
      },
    });
  }
}

/**
 * Invia alla casella di recupero secondaria Admin (e opzionalmente SMTP).
 * Per account Admin con password temporanea: invia le credenziali.
 * Per altri utenti: avvisa gli Admin sulla casella di recupero.
 */
export class EmailNotifier implements PasswordRecoveryNotifier {
  readonly channel = "EMAIL" as const;

  async notifyAdminsOfResetRequest(
    _client: Prisma.TransactionClient,
    payload: PasswordRecoveryNotifyPayload,
  ): Promise<void> {
    const recovery = (await settings.adminRecoveryEmail()).trim();
    if (!recovery) return;

    if (payload.isAdminAccount && payload.temporaryPassword) {
      await sendAdminRecoveryPasswordEmail({
        recoveryEmail: recovery,
        adminEmail: payload.userEmail,
        adminName: payload.userFullName,
        temporaryPassword: payload.temporaryPassword,
      });
      return;
    }

    await sendMail({
      to: recovery,
      subject: `${PRODUCT_NAME} — richiesta recupero password`,
      text: [
        "E' stata registrata una richiesta di reimpostazione password.",
        "",
        `Utente: ${payload.userFullName} <${payload.userEmail}>`,
        `Richiesta: ${payload.requestId}`,
        "",
        "Accedi come Admin e gestisci la richiesta in Utenti → Password dimenticata.",
        payload.link ? `Link: ${payload.link}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    });
  }
}

/** Email recovery attiva se c'e' casella secondaria e non e' disabilitata via env. */
export async function emailNotifierConfigured(): Promise<boolean> {
  if (process.env.PASSWORD_RECOVERY_EMAIL_ENABLED === "false") return false;
  const email = (await settings.adminRecoveryEmail()).trim();
  return Boolean(email);
}

/** Default: InApp + Email verso casella secondaria Admin. */
export async function getPasswordRecoveryNotifier(): Promise<PasswordRecoveryNotifier> {
  if (await emailNotifierConfigured()) {
    return new EmailNotifier();
  }
  return new InAppNotifier();
}

export async function isOutboundEmailAvailable(): Promise<boolean> {
  return (await emailNotifierConfigured()) && isSmtpConfigured();
}

export async function isRecoveryMailboxConfigured(): Promise<boolean> {
  return emailNotifierConfigured();
}
