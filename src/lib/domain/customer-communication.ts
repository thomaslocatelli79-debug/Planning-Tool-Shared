/**
 * Stati comunicazione cliente v3 — grandi e chiari.
 */

export const CUSTOMER_COMMUNICATION_STATUSES = [
  "NON_CONTATTATO",
  "CONTATTATO",
  "IN_ATTESA_CONFERMA",
  "DA_RICONFERMARE",
  "ACCETTATO",
  "RIFIUTATO_MODIFICA",
] as const;
export type CustomerCommunicationStatus =
  (typeof CUSTOMER_COMMUNICATION_STATUSES)[number];

export const CUSTOMER_COMMUNICATION_LABELS: Record<
  CustomerCommunicationStatus,
  string
> = {
  NON_CONTATTATO: "Customer not contacted",
  CONTATTATO: "Customer contacted",
  IN_ATTESA_CONFERMA: "Waiting for customer confirmation",
  DA_RICONFERMARE: "To reconfirm (new date)",
  ACCETTATO: "Customer accepted",
  RIFIUTATO_MODIFICA: "Customer declined / change requested",
};

export function isCustomerAccepted(
  status: string | null | undefined,
): boolean {
  return status === "ACCETTATO";
}

export function customerCommunicationTone(
  status: string | null | undefined,
): "neutral" | "info" | "warning" | "success" | "danger" {
  switch (status) {
    case "ACCETTATO":
      return "success";
    case "IN_ATTESA_CONFERMA":
    case "CONTATTATO":
      return "info";
    case "DA_RICONFERMARE":
    case "RIFIUTATO_MODIFICA":
      return "danger";
    case "NON_CONTATTATO":
    default:
      return "warning";
  }
}
