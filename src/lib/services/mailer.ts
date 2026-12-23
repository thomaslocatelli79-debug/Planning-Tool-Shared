/**
 * Invio e-mail recupero password: SMTP reale se configurato,
 * altrimenti outbox locale in logs/mail-outbox (stesso contenuto destinato alla mail).
 *
 * Sicurezza: con SMTP attivo NON si scrivono password in chiaro su disco.
 * Senza SMTP l'outbox e' il canale di consegna LAN — contiene la password
 * temporanea e va trattato come secret (ACL su logs/, non copiare su NAS condivisi).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";
import { resolveDesktopPaths } from "@/lib/domain/desktop-runtime";
import { PRODUCT_NAME } from "@/lib/domain/product-branding";

export type MailPayload = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export type MailResult = {
  delivered: "smtp" | "outbox";
  to: string;
  outboxPath?: string;
};

function outboxDir(): string {
  const dir = path.join(resolveDesktopPaths().logDir, "mail-outbox");
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** Redige password temporanee se un outbox di audit e' comunque richiesto. */
export function redactMailSecrets(text: string): string {
  return text
    .replace(/Password temporanea:\s*.+/gi, "Password temporanea: [REDACTED]")
    .replace(/temporary password:\s*.+/gi, "temporary password: [REDACTED]");
}

function writeOutbox(payload: MailPayload, redactSecrets: boolean): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(
    outboxDir(),
    `${stamp}-${payload.to.replace(/[^a-z0-9@._-]/gi, "_")}.txt`,
  );
  const text = redactSecrets ? redactMailSecrets(payload.text) : payload.text;
  const body = [
    `To: ${payload.to}`,
    `Subject: ${payload.subject}`,
    `Date: ${new Date().toISOString()}`,
    "",
    text,
  ].join("\n");
  writeFileSync(file, body, "utf8");
  return file;
}

export function getAdminRecoveryEmail(): string {
  return (
    process.env.ADMIN_RECOVERY_EMAIL?.trim() ||
    process.env.PASSWORD_RECOVERY_EMAIL?.trim() ||
    ""
  );
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim(),
  );
}

/**
 * Invia via SMTP se possibile.
 * Outbox locale: solo se SMTP assente (consegna LAN), oppure redacted se SMTP OK.
 */
export async function sendMail(payload: MailPayload): Promise<MailResult> {
  if (!isSmtpConfigured()) {
    const outboxPath = writeOutbox(payload, false);
    return { delivered: "outbox", to: payload.to, outboxPath };
  }

  const port = Number.parseInt(process.env.SMTP_PORT ?? "587", 10);
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST!.trim(),
    port: Number.isFinite(port) ? port : 587,
    secure,
    auth: {
      user: process.env.SMTP_USER!.trim(),
      pass: process.env.SMTP_PASS!.trim(),
    },
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM?.trim() || process.env.SMTP_USER!.trim(),
    to: payload.to,
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
  });

  // Audit trail senza segreti in chiaro.
  const outboxPath = writeOutbox(payload, true);
  return { delivered: "smtp", to: payload.to, outboxPath };
}

export async function sendAdminRecoveryPasswordEmail(params: {
  recoveryEmail: string;
  adminEmail: string;
  adminName: string;
  temporaryPassword: string;
}): Promise<MailResult> {
  const text = [
    `${PRODUCT_NAME} — recupero password Admin`,
    "",
    `Account: ${params.adminName} <${params.adminEmail}>`,
    `Password temporanea: ${params.temporaryPassword}`,
    "",
    "Al primo accesso verra' richiesto di cambiare la password.",
    "Se non hai richiesto tu il reset, contatta immediatamente l'IT.",
  ].join("\n");

  return sendMail({
    to: params.recoveryEmail,
    subject: `${PRODUCT_NAME} — password Admin temporanea`,
    text,
  });
}
