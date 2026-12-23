/**
 * Emergenza locale: reimposta la password di un Admin attivo senza e-mail,
 * senza cancellare il database e senza creare un secondo Admin inutile.
 *
 * Uso:
 *   scripts\reset-admin-password.cmd
 *   scripts\reset-admin-password.cmd --email admin@local.test
 *   scripts\reset-admin-password.cmd --index 1
 */
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

/** Carica variabili da .env senza dipendenze esterne (standalone LAN). */
function loadDotEnv() {
  const envPath = path.join(process.cwd(), ".env");
  if (!existsSync(envPath)) return;
  const text = readFileSync(envPath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function argValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx < 0) return null;
  return process.argv[idx + 1] ?? null;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

async function main() {
  loadDotEnv();

  const { prisma } = await import("../src/lib/db");
  const {
    emergencyResetAdminPassword,
    listActiveAdminsForEmergency,
  } = await import("../src/lib/services/password-reset");

  try {
    console.log("============================================");
    console.log(" Planning Tool - Reset Admin password");
    console.log(" Emergenza LOCALE (nessuna e-mail)");
    console.log("============================================");
    console.log("");

    const admins = await listActiveAdminsForEmergency();
    if (admins.length === 0) {
      console.error("ERRORE: nessun Admin attivo trovato. Database non modificato.");
      process.exitCode = 1;
      return;
    }

    console.log("Admin attivi (hash password NON mostrati):");
    admins.forEach((admin, index) => {
      const lock =
        admin.lockedUntil && admin.lockedUntil > new Date() ? " [BLOCCATO]" : "";
      const must = admin.mustChangePassword ? " [deve cambiare password]" : "";
      console.log(
        `  ${index + 1}. ${admin.fullName} <${admin.email}> (${admin.username})${lock}${must}`,
      );
    });
    console.log("");

    let selected = admins[0]!;
    const emailArg = argValue("--email") ?? argValue("-e");
    const indexArg = argValue("--index") ?? argValue("-i");
    const nonInteractive =
      hasFlag("--yes") || Boolean(emailArg) || Boolean(indexArg);

    if (emailArg) {
      const needle = emailArg.trim().toLowerCase();
      const found = admins.find(
        (admin) =>
          admin.email.toLowerCase() === needle ||
          admin.username.toLowerCase() === needle ||
          admin.id === emailArg.trim(),
      );
      if (!found) {
        console.error(`ERRORE: Admin "${emailArg}" non trovato tra gli attivi.`);
        process.exitCode = 1;
        return;
      }
      selected = found;
    } else if (indexArg) {
      const n = Number.parseInt(indexArg, 10);
      if (!Number.isFinite(n) || n < 1 || n > admins.length) {
        console.error("ERRORE: indice non valido.");
        process.exitCode = 1;
        return;
      }
      selected = admins[n - 1]!;
    } else if (admins.length > 1) {
      const rl = createInterface({ input, output });
      const answer = await rl.question(
        `Seleziona Admin [1-${admins.length}] (default 1): `,
      );
      rl.close();
      const n = answer.trim() ? Number.parseInt(answer.trim(), 10) : 1;
      if (!Number.isFinite(n) || n < 1 || n > admins.length) {
        console.error("ERRORE: selezione non valida. Nessuna modifica.");
        process.exitCode = 1;
        return;
      }
      selected = admins[n - 1]!;
    }

    if (!nonInteractive) {
      const rl = createInterface({ input, output });
      const confirm = await rl.question(
        `Confermi reset password per ${selected.email}? Digita SI: `,
      );
      rl.close();
      if (confirm.trim().toUpperCase() !== "SI") {
        console.log("Operazione annullata. Database non modificato.");
        return;
      }
    }

    const result = await emergencyResetAdminPassword({
      adminUserId: selected.id,
    });

    console.log("");
    console.log("OK: password Admin reimpostata.");
    console.log(`Utente: ${result.userFullName} <${result.userEmail}>`);
    console.log("Password temporanea (mostrata UNA SOLA VOLTA):");
    console.log(result.temporaryPassword);
    console.log("");
    console.log("Al prossimo login l'Admin dovra' cambiare la password.");
    console.log("Le sessioni esistenti sono state invalidate.");
    console.log(
      "Il database e i dati di pianificazione NON sono stati cancellati.",
    );
  } finally {
    await prisma.$disconnect().catch(() => undefined);
  }
}

main().catch((error) => {
  console.error("ERRORE durante il reset di emergenza:");
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
