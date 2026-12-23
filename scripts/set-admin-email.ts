/**
 * Aggiorna l'e-mail dell'Admin esistente senza ricreare l'utente.
 * Uso: node node_modules/tsx/dist/cli.mjs scripts/set-admin-email.ts --email nome@azienda.it
 */
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

function loadDotEnv() {
  const envPath = path.join(process.cwd(), ".env");
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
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
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function argValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx < 0) return null;
  return process.argv[idx + 1] ?? null;
}

loadDotEnv();
const prisma = new PrismaClient();

async function main() {
  const emailRaw = argValue("--email") ?? argValue("-e");
  if (!emailRaw?.trim()) {
    console.error("ERRORE: specificare --email nome@azienda.it");
    process.exitCode = 1;
    return;
  }
  const email = emailRaw.trim().toLowerCase();
  if (!email.includes("@") || email.includes("insert_real_admin_email")) {
    console.error("ERRORE: e-mail non valida o placeholder non sostituito.");
    process.exitCode = 1;
    return;
  }
  if (
    email.endsWith("@local.test") ||
    email.endsWith("@example.com") ||
    email.startsWith("demo@") ||
    email.startsWith("test@")
  ) {
    console.error("ERRORE: e-mail demo/test non consentita per produzione.");
    process.exitCode = 1;
    return;
  }

  const admins = await prisma.user.findMany({
    where: { role: "ADMIN", deletedAt: null, isActive: true },
    select: { id: true, email: true, username: true },
  });
  if (admins.length === 0) {
    console.error("ERRORE: nessun Admin attivo.");
    process.exitCode = 1;
    return;
  }
  if (admins.length > 1) {
    console.error("ERRORE: piu' Admin attivi: specificare quale con --id.");
    for (const a of admins) console.error(`  ${a.id} ${a.username} ${a.email}`);
    process.exitCode = 1;
    return;
  }

  const admin = admins[0]!;
  const clash = await prisma.user.findFirst({
    where: {
      email,
      id: { not: admin.id },
      deletedAt: null,
    },
    select: { id: true, username: true, email: true },
  });
  if (clash) {
    console.error("CONFLITTO: e-mail gia' usata da altro utente.");
    console.error(`  id=${clash.id} username=${clash.username} email=${clash.email}`);
    console.error("Nessuna modifica effettuata.");
    process.exitCode = 1;
    return;
  }

  if (admin.email === email) {
    console.log("E-mail Admin gia' impostata:", email);
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: admin.id },
      data: { email },
    });
    await tx.auditLog.create({
      data: {
        userId: admin.id,
        userLabel: "EMERGENCY_LOCAL_SCRIPT",
        action: "ADMIN_EMAIL_UPDATED",
        entity: "User",
        entityId: admin.id,
        entityLabel: email,
        summary: `E-mail Admin aggiornata da ${admin.email} a ${email}`,
        status: "OK",
      },
    });
  });

  console.log("OK: e-mail Admin aggiornata.");
  console.log("username=" + admin.username);
  console.log("email=" + email);
  console.log("id=" + admin.id);
  console.log("Password e storico invariati.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
