/**
 * Purge NON distruttivo dei soli dati dimostrativi noti (codici DEMO / local.test).
 * Non cancella dati reali creati in produzione.
 *
 * Uso: node scripts/purge-demo-data.mjs
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEMO_PROJECT_PREFIXES = ["COM-2026-", "DEMO-", "E2E-"];
/** Codici residui noti da seed pilota precedenti. */
const DEMO_PROJECT_CODES = ["ID7123", "ID8990"];
const DEMO_SUPPLIER_CODES = ["INST-01", "INST-02", "INST-03", "DEMO-ALFA", "DEMO-BETA"];
const DEMO_EMAILS = [
  "operations@local.test",
  "planner@local.test",
  "marta@local.test",
  "sara@local.test",
  "installatore@local.test",
  "viewer@local.test",
  "alfa@local.test",
  "beta@local.test",
  "hs@local.test",
];

async function main() {
  console.log("Purge dati demo (soft)…");

  const projects = await prisma.project.findMany({
    where: {
      OR: [
        ...DEMO_PROJECT_PREFIXES.map((p) => ({ code: { startsWith: p } })),
        { code: { in: DEMO_PROJECT_CODES } },
      ],
    },
    select: { id: true, code: true },
  });
  const projectIds = projects.map((p) => p.id);

  if (projectIds.length) {
    await prisma.notification.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.comment.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.issue.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.returnVisit.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.preplanning.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.planningAssignment.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.planningProposal.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.planningRevision.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.readinessItem.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.liftEquipment.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.activityUpdate.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.projectTechnicalData.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.projectContact.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.project.deleteMany({ where: { id: { in: projectIds } } });
  }

  await prisma.holiday.deleteMany({
    where: { name: { contains: "demo" } },
  });

  const demoUsers = await prisma.user.findMany({
    where: { email: { in: DEMO_EMAILS } },
    select: { id: true },
  });
  const userIds = demoUsers.map((u) => u.id);
  if (userIds.length) {
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userPreference.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }

  const teams = await prisma.team.findMany({
    where: {
      OR: [
        { code: { startsWith: "SQ" } },
        { code: { startsWith: "ALFA" } },
        { code: { startsWith: "BETA" } },
      ],
      supplier: { code: { in: DEMO_SUPPLIER_CODES } },
    },
    select: { id: true },
  });
  const teamIds = teams.map((t) => t.id);
  if (teamIds.length) {
    await prisma.teamAvailability.deleteMany({ where: { teamId: { in: teamIds } } });
    await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
  }

  await prisma.supplier.deleteMany({
    where: { code: { in: DEMO_SUPPLIER_CODES } },
  });

  const remaining = {
    projects: await prisma.project.count({ where: { deletedAt: null } }),
    suppliers: await prisma.supplier.count({ where: { deletedAt: null } }),
    users: await prisma.user.count({ where: { deletedAt: null } }),
    teams: await prisma.team.count({ where: { deletedAt: null } }),
  };
  console.log("Purge completato. Residui:", remaining);
  console.log("Admin bootstrap conservato se presente (admin@local.test).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
