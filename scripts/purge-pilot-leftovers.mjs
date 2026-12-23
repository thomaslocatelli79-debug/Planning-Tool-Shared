/**
 * Rimuove refusi operativi noti dal DB di pilot/produzione pulita.
 * NON è un reset: tocca solo codici esplicitamente elencati.
 *
 * Uso: node scripts/purge-pilot-leftovers.mjs
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** Commesse residue da seed/demo precedenti (non dati operativi reali). */
const LEFTOVER_PROJECT_CODES = ["ID7123", "ID8990"];

async function main() {
  console.log("Pulizia refusi pilot…");

  const projects = await prisma.project.findMany({
    where: {
      OR: [
        { code: { in: LEFTOVER_PROJECT_CODES } },
        { code: { startsWith: "COM-2026-" } },
        { code: { startsWith: "DEMO-" } },
        { code: { startsWith: "E2E-" } },
      ],
    },
    select: { id: true, code: true },
  });

  const projectIds = projects.map((p) => p.id);
  console.log(
    `Commesse da rimuovere: ${projects.map((p) => p.code).join(", ") || "(nessuna)"}`,
  );

  if (projectIds.length) {
    await prisma.notification.deleteMany({
      where: { projectId: { in: projectIds } },
    });
    await prisma.comment.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.issue.deleteMany({ where: { projectId: { in: projectIds } } });
    await prisma.returnVisit.deleteMany({
      where: { projectId: { in: projectIds } },
    });
    await prisma.preplanning.deleteMany({
      where: { projectId: { in: projectIds } },
    });
    await prisma.planningAssignment.deleteMany({
      where: { projectId: { in: projectIds } },
    });
    await prisma.planningProposal.deleteMany({
      where: { projectId: { in: projectIds } },
    });
    await prisma.planningRevision.deleteMany({
      where: { projectId: { in: projectIds } },
    });
    await prisma.readinessItem.deleteMany({
      where: { projectId: { in: projectIds } },
    });
    await prisma.liftEquipment.deleteMany({
      where: { projectId: { in: projectIds } },
    });
    await prisma.activityUpdate.deleteMany({
      where: { projectId: { in: projectIds } },
    });
    await prisma.projectTechnicalData.deleteMany({
      where: { projectId: { in: projectIds } },
    });
    await prisma.projectContact.deleteMany({
      where: { projectId: { in: projectIds } },
    });
    await prisma.project.deleteMany({ where: { id: { in: projectIds } } });
  }

  // Proposte / notifiche orfane residue
  await prisma.planningProposal.deleteMany({
    where: {
      project: { code: { in: LEFTOVER_PROJECT_CODES } },
    },
  });

  const remaining = {
    projects: await prisma.project.count({ where: { deletedAt: null } }),
    proposals: await prisma.planningProposal.count({
      where: { deletedAt: null, status: "IN_ATTESA" },
    }),
    issues: await prisma.issue.count({
      where: { deletedAt: null, status: { not: "CHIUSA" } },
    }),
    suppliers: await prisma.supplier.count({ where: { deletedAt: null } }),
    teams: await prisma.team.count({ where: { deletedAt: null } }),
    users: await prisma.user.count({ where: { deletedAt: null } }),
  };

  console.log("Pulizia completata. Stato operativo:", remaining);
  if (remaining.projects === 0) {
    console.log("OK: database operativo vuoto (pronto per pilot).");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
