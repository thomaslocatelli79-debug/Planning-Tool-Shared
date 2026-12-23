/**
 * Password bootstrap Admin — mai un fallback fisso in produzione.
 * Genera una password temporanea crittograficamente sicura e la stampa
 * una sola volta su stdout (non nei log applicativi).
 */
import { randomBytes } from "node:crypto";
import { checkPasswordStrength, generateTemporaryPassword } from "./password";

export type BootstrapPasswordResolution =
  | { source: "env"; password: string }
  | { source: "generated"; password: string };

/**
 * Risolve la password bootstrap Admin per la CREAZIONE iniziale.
 * - Se BOOTSTRAP_ADMIN_PASSWORD e' impostata e valida: usala.
 * - Altrimenti: genera una password temporanea sicura.
 * Non esiste alcun fallback fisso tipo Admin123!.
 */
export function resolveBootstrapAdminPassword(
  envValue: string | undefined = process.env.BOOTSTRAP_ADMIN_PASSWORD,
): BootstrapPasswordResolution {
  const fromEnv = envValue?.trim();
  if (fromEnv) {
    const check = checkPasswordStrength(fromEnv);
    if (!check.ok) {
      throw new Error(
        `BOOTSTRAP_ADMIN_PASSWORD non valida: ${check.message}`,
      );
    }
    return { source: "env", password: fromEnv };
  }

  // Genera finche' i requisiti di complessita' sono soddisfatti (sempre con generateTemporaryPassword).
  let password = generateTemporaryPassword();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (checkPasswordStrength(password).ok) {
      return { source: "generated", password };
    }
    password = `${generateTemporaryPassword()}${randomBytes(2).toString("hex")}`;
  }
  throw new Error("Impossibile generare una password bootstrap sicura.");
}

/** Stampa una sola volta su stdout (non logger file). */
export function printBootstrapPasswordOnce(password: string): void {
  const lines = [
    "",
    "============================================================",
    "ADMIN BOOTSTRAP — PASSWORD TEMPORANEA (mostrata una sola volta)",
    "Utente: admin@local.test / username: admin",
    `Password temporanea: ${password}`,
    "Cambio password OBBLIGATORIO al primo accesso.",
    "Conservala in un canale sicuro; non viene salvata in chiaro.",
    "============================================================",
    "",
  ];
  process.stdout.write(`${lines.join("\n")}\n`);
}
