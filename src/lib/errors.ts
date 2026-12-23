/**
 * Gestione errori centralizzata.
 *
 * All'utente arrivano solo messaggi in italiano comprensibili; i dettagli
 * tecnici restano nei log del server. Nessun messaggio contiene password o
 * dati sensibili.
 */
import { ZodError } from "zod";

export class AppError extends Error {
  readonly code: string;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    options?: { code?: string; fieldErrors?: Record<string, string> },
  ) {
    super(message);
    this.name = "AppError";
    this.code = options?.code ?? "ERRORE";
    this.fieldErrors = options?.fieldErrors;
  }
}

export class PermissionError extends AppError {
  constructor(message = "You do not have permission to perform this operation.") {
    super(message, { code: "PERMESSO_NEGATO" });
    this.name = "PermissionError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "The requested item no longer exists.") {
    super(message, { code: "NON_TROVATO" });
    this.name = "NotFoundError";
  }
}

export class ConcurrencyError extends AppError {
  constructor(
    message = "Another user has changed this data in the meantime. Reload the page to see the updated version.",
  ) {
    super(message, { code: "CONFLITTO_MODIFICHE" });
    this.name = "ConcurrencyError";
  }
}

export class ValidationError extends AppError {
  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message, { code: "DATI_NON_VALIDI", fieldErrors });
    this.name = "ValidationError";
  }
}

export type ActionResult<T = undefined> =
  | { ok: true; message: string; data?: T }
  | {
      ok: false;
      message: string;
      code?: string;
      fieldErrors?: Record<string, string>;
      /** Payload strutturato (es. conflitti ripianificazione). */
      details?: unknown;
    };

export function actionOk<T>(message: string, data?: T): ActionResult<T> {
  return { ok: true, message, data };
}

export function actionFail<T = undefined>(
  message: string,
  options?: { code?: string; fieldErrors?: Record<string, string> },
): ActionResult<T> {
  return {
    ok: false,
    message,
    code: options?.code,
    fieldErrors: options?.fieldErrors,
  };
}

const FIELD_LABELS: Record<string, string> = {
  siteAccess: "Site access",
  hsDocs: "H&S documentation",
  delivery: "Material delivery",
  unloading: "Unloading",
  liftResponsibility: "Lifting-equipment responsibility",
  projectId: "Project",
  startDate: "Start date",
  teamId: "Crew",
};

function humanizeZodMessage(message: string, path: string): string {
  // Zod 4 default invalid_type (EN) — non mostrare mai al planner.
  if (
    /expected string, received undefined/i.test(message) ||
    /expected string, received null/i.test(message)
  ) {
    const label = FIELD_LABELS[path];
    return label
      ? `${label} is required.`
      : "Complete all required fields.";
  }
  if (/^Too small/i.test(message) || /at least 1/i.test(message)) {
    const label = FIELD_LABELS[path];
    return label
      ? `${label}: select at least one option.`
      : "Select at least one option.";
  }
  if (
    /^Invalid option/i.test(message) ||
    /^Invalid input:/i.test(message) ||
    /^Invalid enum value/i.test(message)
  ) {
    return "Some data is not valid. Check the highlighted fields.";
  }
  if (/ZodError/i.test(message)) {
    return "Some data is not valid.";
  }
  return message;
}

function zodFieldErrors(error: ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!result[key]) result[key] = humanizeZodMessage(issue.message, key);
  }
  return result;
}

/**
 * Converte qualunque errore in un risultato mostrabile all'utente.
 * Gli errori inattesi vengono registrati nei log del server.
 */
export function toActionResult<T = undefined>(error: unknown): ActionResult<T> {
  if (error instanceof ZodError) {
    const fieldErrors = zodFieldErrors(error);
    const first = Object.values(fieldErrors)[0];
    return actionFail(first ?? "Some data is not valid.", {
      code: "DATI_NON_VALIDI",
      fieldErrors,
    });
  }

  if (error instanceof AppError) {
    return actionFail(error.message, {
      code: error.code,
      fieldErrors: error.fieldErrors,
    });
  }

  console.error("[errore-non-gestito]", error);
  return actionFail(
    "A problem occurred while saving. Try again; if the problem continues, tell the administrator.",
    { code: "ERRORE_INTERNO" },
  );
}

/** Verifica di concorrenza ottimistica basata sul numero di versione. */
export function assertVersion(current: number, provided: number | null): void {
  if (provided == null) return;
  if (current !== provided) throw new ConcurrencyError();
}
