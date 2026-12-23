/**
 * Seed SOAK — database dedicato data/soak.db (MAI produzione).
 * ~300 progetti, 20 squadre, 8 settimane, 4 planner + ops + 3 installatori.
 */
import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { addDays, startOfDay, startOfWeek } from "date-fns";
import { hashPassword } from "../src/lib/auth/password";
import { SETTING_DEFINITIONS } from "../src/lib/domain/settings";
import { teamColorFromCode } from "../src/lib/domain/team-color";

const root = process.cwd();
const dbFile = path.join(root, "data", "soak.db");
process.env.DATABASE_URL = "file:../data/soak.db";
process.env.SESSION_SECRET =
  process.env.SESSION_SECRET ??
  "segreto-solo-per-soak-test-planning-tool-32";

mkdirSync(path.join(root, "data"), { recursive: true });
for (const suffix of ["", "-journal", "-wal", "-shm"]) {
  const f = `${dbFile}${suffix}`;
  if (existsSync(f)) rmSync(f, { force: true });
}

const migrate = spawnSync(
  "npx",
  ["prisma", "migrate", "deploy"],
  {
    cwd: root,
    env: { ...process.env, DATABASE_URL: "file:../data/soak.db" },
    stdio: "inherit",
    shell: process.platform === "win32",
  },
);
if (migrate.status !== 0) process.exit(migrate.status ?? 1);

const prisma = new PrismaClient();
const MONDAY = startOfWeek(startOfDay(new Date()), { weekStartsOn: 1 });
const day = (offset: number) => addDays(MONDAY, offset);
const PASS = "SoakTest123!";

const ROLES = [
  ["ADMIN", "Amministratore", 1],
  ["OPERATIONS_MANAGER", "Responsabile Operations", 2],
  ["PLANNER", "Planner", 3],
  ["HS_USER", "Utente H&S", 4],
  ["INSTALLATORE", "Installatore", 5],
  ["INSTALLATORE_ADMIN", "Installatore admin", 6],
  ["INSTALLATORE_USER", "Installatore operativo", 7],
  ["VIEWER", "Sola lettura", 8],
] as const;

async function main() {
  console.log("[soak-seed] Avvio su data/soak.db ...");
  const passwordHash = await hashPassword(PASS);

  for (const [code, label, sortOrder] of ROLES) {
    await prisma.role.upsert({
      where: { code },
      create: { code, label, description: label, sortOrder },
      update: { label, sortOrder },
    });
  }

  for (const def of SETTING_DEFINITIONS) {
    await prisma.appSetting.upsert({
      where: { key: def.key },
      create: {
        key: def.key,
        value: String(def.defaultValue),
        valueType: def.valueType,
        group: def.group,
        label: def.label,
        description: def.description,
      },
      update: {},
    });
  }

  const suppliers = [];
  for (let i = 1; i <= 4; i += 1) {
    suppliers.push(
      await prisma.supplier.create({
        data: {
          code: `SOAK-S${i}`,
          name: `Fornitore Soak ${i}`,
          isActive: true,
          isMainInstaller: i === 1,
          defaultTeamCount: 5,
          defaultTechniciansPerTeam: 2,
        },
      }),
    );
  }

  const teams = [];
  for (let i = 1; i <= 20; i += 1) {
    const supplier = suppliers[(i - 1) % suppliers.length]!;
    const code = `SQ${String(i).padStart(2, "0")}`;
    teams.push(
      await prisma.team.create({
        data: {
          code,
          name: `Squadra Soak ${i}`,
          supplierId: supplier.id,
          defaultTechnicians: 2 + (i % 2),
          color: teamColorFromCode(code),
          isActive: true,
          leadName: `Capo ${i}`,
          province: "MI",
          region: "Lombardia",
          macroArea: "NORD",
          baseCity: "Milano",
        },
      }),
    );
  }

  const usersSpec = [
    { key: "p1", email: "planner1@soak.test", role: "PLANNER", name: "Planner Uno" },
    { key: "p2", email: "planner2@soak.test", role: "PLANNER", name: "Planner Due" },
    { key: "p3", email: "planner3@soak.test", role: "PLANNER", name: "Planner Tre" },
    { key: "p4", email: "planner4@soak.test", role: "PLANNER", name: "Planner Quattro" },
    {
      key: "ops",
      email: "ops@soak.test",
      role: "OPERATIONS_MANAGER",
      name: "Operations Soak",
    },
    {
      key: "ia",
      email: "inst-a@soak.test",
      role: "INSTALLATORE_USER",
      name: "Installatore A",
      supplierId: suppliers[0]!.id,
    },
    {
      key: "ib",
      email: "inst-b@soak.test",
      role: "INSTALLATORE_USER",
      name: "Installatore B",
      supplierId: suppliers[1]!.id,
    },
    {
      key: "ic",
      email: "inst-c@soak.test",
      role: "INSTALLATORE_ADMIN",
      name: "Installatore C",
      supplierId: suppliers[2]!.id,
    },
  ] as const;

  const users: Record<string, { id: string; email: string; role: string; supplierId: string | null }> =
    {};
  for (const u of usersSpec) {
    const created = await prisma.user.create({
      data: {
        email: u.email,
        username: u.email.split("@")[0]!,
        fullName: u.name,
        role: u.role,
        passwordHash,
        mustChangePassword: false,
        supplierId: "supplierId" in u ? u.supplierId : null,
        isActive: true,
      },
    });
    users[u.key] = {
      id: created.id,
      email: created.email,
      role: created.role,
      supplierId: created.supplierId,
    };
  }

  const planners = [users.p1!, users.p2!, users.p3!, users.p4!];
  let assignments = 0;
  let preplannings = 0;
  let returns = 0;
  let issues = 0;
  let proposals = 0;

  const projectBatch = [];
  for (let i = 1; i <= 300; i += 1) {
    const planner = planners[(i - 1) % planners.length]!;
    const supplier = suppliers[(i - 1) % suppliers.length]!;
    const teamIndex = (i - 1) % teams.length;
    const team = teams[teamIndex]!;
    // Slot non sovrapposti per squadra: durata 2g + gap 1g.
    const slotOnTeam = Math.floor((i - 1) / teams.length);
    const startOff = slotOnTeam * 3;
    const duration = 2;
    const start = day(startOff);
    const end = addDays(start, duration - 1);
    const isPre = i % 7 === 0;
    const confirmed = !isPre && i % 5 !== 0;
    const code = `SOAK-${String(i).padStart(4, "0")}`;

    projectBatch.push({
      code,
      title: `Commessa soak ${i}`,
      customerName: `Cliente ${i}`,
      siteAddress: `Via Soak ${i}`,
      city: "Milano",
      province: "MI",
      region: "Lombardia",
      macroArea: "NORD",
      mapsUrl: "https://maps.example/soak",
      plannerId: planner.id,
      supplierId: supplier.id,
      assignedTeamId: team.id,
      priority: i % 11 === 0 ? "ALTA" : "NORMALE",
      status: confirmed ? "CONFERMATA" : isPre ? "DA_COMPLETARE" : "PRECONFERMATA",
      planningStatus: confirmed ? "CONFERMATA" : isPre ? "PREPIANIFICATA" : "IN_PROPOSTA",
      isPreplanning: isPre,
      plannedStart: start,
      plannedEnd: end,
      durationDays: duration,
      technicians: 2,
      matrixCategory: confirmed ? "CONFERMATO" : isPre ? "PREPLANNING" : "DA_VERIFICARE",
      customerCommunicationStatus: confirmed ? "ACCETTATO" : "NON_CONTATTATO",
      customerContacted: confirmed,
      simplifiedReadinessResult: confirmed ? "READY" : "TO_VERIFY",
      readinessPercent: confirmed ? 100 : 40,
      hsSiteAccessStatus: confirmed ? "AZIENDA_TECNICI_ACCREDITATI" : "ACCESSO_IN_ATTESA",
      hsDocsStatus: confirmed ? "DOC_APPROVATA" : "DOC_DA_INVIARE",
      deliveryStatus: "GIA_CONSEGNATO",
      unloadingStatus: "FORNITORE",
      liftingResponsibility: "NON_RICHIESTO",
      electricalPreparationsJson: ["PRESA_FORZA"],
      civilPreparationsJson: ["NESSUNA"],
      otherWorksNote: "Nessuna",
      liftingEquipmentTypesJson: [],
      createdById: planner.id,
      meta: { teamId: team.id, start, end, duration, isPre, confirmed, supplierId: supplier.id },
    });
  }

  for (const p of projectBatch) {
    const { meta, ...data } = p;
    const project = await prisma.project.create({ data });

    await prisma.planningAssignment.create({
      data: {
        projectId: project.id,
        teamId: meta.teamId,
        startDate: meta.start,
        endDate: meta.end,
        technicians: 2,
        durationDays: meta.duration,
        status: "ATTIVA",
        confirmedByCompany: meta.confirmed,
        confirmedBySupplier: true,
        createdById: data.plannerId!,
      },
    });
    assignments += 1;

    if (meta.isPre) {
      await prisma.preplanning.create({
        data: {
          projectId: project.id,
          supplierId: meta.supplierId,
          teamId: meta.teamId,
          startDate: meta.start,
          endDate: meta.end,
          durationDays: meta.duration,
          technicians: 2,
          status: "PREPLANNED",
          createdById: data.plannerId!,
        },
      });
      preplannings += 1;
    }

    // Returns su date dedicate (dopo l'orizzonte progetti) per non sporcare overlap.
    if (p.code.endsWith("0")) {
      const n = Number(p.code.replace("SOAK-", ""));
      const retStart = addDays(day(0), 200 + Math.floor(n / 10));
      await prisma.returnVisit.create({
        data: {
          projectId: project.id,
          supplierId: meta.supplierId,
          teamId: teams[(assignments + 3) % teams.length]!.id,
          type: assignments % 2 === 0 ? "RITORNO" : "SNAG",
          reason: "Soak return",
          priority: "ALTA",
          durationDays: 1,
          technicians: 1,
          plannedStart: retStart,
          plannedEnd: retStart,
          status: "PIANIFICATO",
          createdById: data.plannerId!,
        },
      });
      returns += 1;
    }

    if (p.code.endsWith("5")) {
      await prisma.issue.create({
        data: {
          projectId: project.id,
          category: "MEZZI",
          description: "Problema soak: mezzo non presente",
          severity: "MEDIA",
          status: "APERTO",
          impactsPlanning: true,
          createdById: data.plannerId!,
        },
      });
      issues += 1;
    }

    if (p.code.endsWith("3") && !meta.confirmed) {
      await prisma.planningProposal.create({
        data: {
          projectId: project.id,
          kind: "CONTROPROPOSTA",
          status: "IN_ATTESA",
          startDate: addDays(meta.start, 1),
          endDate: addDays(meta.end, 1),
          teamId: meta.teamId,
          technicians: 2,
          durationDays: meta.duration,
          motivation: "Proposta soak installatore",
          createdById: users.ia!.id,
        },
      });
      proposals += 1;
    }
  }

  // Slot libero dedicato per race tests (settimana +9)
  await prisma.team.update({
    where: { id: teams[0]!.id },
    data: { notes: "SOAK_RACE_TEAM" },
  });

  const summary = {
    db: "data/soak.db",
    users: Object.keys(users).length,
    suppliers: suppliers.length,
    teams: teams.length,
    projects: 300,
    assignments,
    preplannings,
    returns,
    issues,
    proposals,
    password: PASS,
  };
  console.log("[soak-seed] Completato:", JSON.stringify(summary, null, 2));
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
