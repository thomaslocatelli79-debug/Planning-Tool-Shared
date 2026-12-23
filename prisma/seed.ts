/**
 * Seed PRODUZIONE — Planning Tool 4.0
 *
 * Solo configurazione di sistema:
 * - ruoli (incluso HS_USER);
 * - impostazioni (AppSetting);
 * - cataloghi personalizzabili (opzioni dropdown);
 * - utente Admin bootstrap (cambio password obbligatorio).
 *
 * Nessun fornitore, squadra, commessa, problema o dato fittizio operativo.
 * Per dati dimostrativi: npm run db:seed-demo
 *
 * Password Admin:
 * - se BOOTSTRAP_ADMIN_PASSWORD e' impostata: usata (deve rispettare i requisiti);
 * - altrimenti: generata in modo crittograficamente sicuro e stampata UNA volta su stdout;
 * - mai un fallback fisso (es. Admin123!).
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import {
  printBootstrapPasswordOnce,
  resolveBootstrapAdminPassword,
} from "../src/lib/auth/bootstrap-password";
import { SETTING_DEFINITIONS } from "../src/lib/domain/settings";
import { DEFAULT_CONFIG_CATALOGS } from "../src/lib/domain/config-catalog";

const prisma = new PrismaClient();

const ROLES = [
  {
    code: "ADMIN",
    label: "Amministratore",
    description: "Gestione completa: utenti, personalizzazione, backup, audit.",
    sortOrder: 1,
  },
  {
    code: "OPERATIONS_MANAGER",
    label: "Responsabile Operations",
    description: "Vede tutto, approva o forza pianificazioni, risolve conflitti.",
    sortOrder: 2,
  },
  {
    code: "PLANNER",
    label: "Planner",
    description: "Crea preplanning, readiness, comunicazione cliente, Green Light.",
    sortOrder: 3,
  },
  {
    code: "HS_USER",
    label: "Utente H&S",
    description: "Revisiona e conferma Accesso/H&S sulle commesse.",
    sortOrder: 4,
  },
  {
    code: "INSTALLATORE",
    label: "Installatore (legacy)",
    description: "Compatibilita' legacy — preferire INSTALLATORE_ADMIN/USER.",
    sortOrder: 5,
  },
  {
    code: "INSTALLATORE_ADMIN",
    label: "Installatore admin fornitore",
    description: "Planning e capacita' del proprio fornitore.",
    sortOrder: 6,
  },
  {
    code: "INSTALLATORE_USER",
    label: "Installatore operativo",
    description: "Accetta/propone, note, segnala problemi.",
    sortOrder: 7,
  },
  {
    code: "VIEWER",
    label: "Sola lettura",
    description: "Consultazione senza possibilita' di modifica.",
    sortOrder: 8,
  },
] as const;

async function main() {
  console.log("Seed PRODUZIONE Planning Tool 4.0: avvio...");

  for (const role of ROLES) {
    await prisma.role.upsert({
      where: { code: role.code },
      create: role,
      update: {
        label: role.label,
        description: role.description,
        sortOrder: role.sortOrder,
      },
    });
  }

  for (const setting of SETTING_DEFINITIONS) {
    await prisma.appSetting.upsert({
      where: { key: setting.key },
      create: {
        key: setting.key,
        value: setting.defaultValue,
        label: setting.label,
        description: setting.description,
        group: setting.group,
        valueType: setting.valueType,
      },
      update: {
        label: setting.label,
        description: setting.description,
        group: setting.group,
        valueType: setting.valueType,
      },
    });
  }

  for (const catalog of DEFAULT_CONFIG_CATALOGS) {
    for (const [index, item] of catalog.items.entries()) {
      await prisma.configOption.upsert({
        where: {
          category_code: { category: catalog.category, code: item.code },
        },
        create: {
          category: catalog.category,
          code: item.code,
          label: item.label,
          sortOrder: index + 1,
          isActive: true,
          requiresText: item.requiresText ?? false,
        },
        update: {
          label: item.label,
          sortOrder: index + 1,
          requiresText: item.requiresText ?? false,
        },
      });
    }
  }

  const existingAdmin = await prisma.user.findUnique({
    where: { email: "admin@local.test" },
  });

  if (!existingAdmin) {
    const resolved = resolveBootstrapAdminPassword();
    if (resolved.source === "generated") {
      printBootstrapPasswordOnce(resolved.password);
    } else {
      process.stdout.write(
        "Admin bootstrap: password da BOOTSTRAP_ADMIN_PASSWORD (cambio obbligatorio al primo accesso).\n",
      );
    }
    const passwordHash = await hashPassword(resolved.password);
    await prisma.user.create({
      data: {
        email: "admin@local.test",
        username: "admin",
        fullName: "Amministratore",
        role: "ADMIN",
        passwordHash,
        mustChangePassword: true,
        isActive: true,
      },
    });
  } else {
    await prisma.user.update({
      where: { email: "admin@local.test" },
      data: {
        role: "ADMIN",
        isActive: true,
      },
    });
    console.log(
      "Admin bootstrap gia' presente: password non modificata.",
    );
  }

  const counts = {
    roles: await prisma.role.count(),
    settings: await prisma.appSetting.count(),
    configOptions: await prisma.configOption.count({
      where: { deletedAt: null },
    }),
    users: await prisma.user.count({ where: { deletedAt: null } }),
    suppliers: await prisma.supplier.count({ where: { deletedAt: null } }),
    projects: await prisma.project.count({ where: { deletedAt: null } }),
  };

  console.log("Seed PRODUZIONE completato.");
  console.log(JSON.stringify(counts, null, 2));
  console.log("Per dati dimostrativi: npm run db:seed-demo");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
