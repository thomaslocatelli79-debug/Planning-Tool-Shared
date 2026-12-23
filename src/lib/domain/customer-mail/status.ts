import { CUSTOMER_MAIL_EVENTS, type CustomerMailEvent } from "./types";

/**
 * State machine bozza mail cliente.
 * OPEN/GENERATE → GENERATA; COPY esplicita → COPIATA; MARK_SENT esplicito → INVIATA.
 */
export function statusOnGenerate(): CustomerMailEvent {
  return CUSTOMER_MAIL_EVENTS.GENERATED;
}

export function statusOnCopy(current: CustomerMailEvent): CustomerMailEvent {
  if (current === CUSTOMER_MAIL_EVENTS.SENT) return CUSTOMER_MAIL_EVENTS.SENT;
  return CUSTOMER_MAIL_EVENTS.COPIED;
}

export function statusOnMarkSent(): CustomerMailEvent {
  return CUSTOMER_MAIL_EVENTS.SENT;
}

export function statusLabel(status: CustomerMailEvent): string {
  if (status === CUSTOMER_MAIL_EVENTS.SENT) return "Status: Sent (manual)";
  const label =
    status === CUSTOMER_MAIL_EVENTS.GENERATED
      ? "Generated"
      : status === CUSTOMER_MAIL_EVENTS.COPIED
        ? "Copied"
        : status;
  return `Status: ${label} — not sent`;
}

export function isCopiedStatus(status: CustomerMailEvent): boolean {
  return status === CUSTOMER_MAIL_EVENTS.COPIED;
}

export function isGeneratedStatus(status: CustomerMailEvent): boolean {
  return status === CUSTOMER_MAIL_EVENTS.GENERATED;
}
