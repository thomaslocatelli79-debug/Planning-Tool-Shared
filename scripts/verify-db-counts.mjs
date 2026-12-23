/**
 * Conteggio entità v2 sul database corrente (non distruttivo).
 * Uso: node scripts/verify-db-counts.mjs
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

try {
  const [
    suppliers,
    teams,
    users,
    projects,
    preplannings,
    returnVisits,
    assignments,
    holidays,
  ] = await Promise.all([
    prisma.supplier.count({ where: { deletedAt: null } }),
    prisma.team.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.project.count({ where: { deletedAt: null } }),
    prisma.preplanning.count({ where: { deletedAt: null } }),
    prisma.returnVisit.count({ where: { deletedAt: null } }),
    prisma.planningAssignment.count({
      where: { deletedAt: null, status: "ATTIVA" },
    }),
    prisma.holiday.count(),
  ]);

  const result = {
    suppliers,
    teams,
    users,
    projects,
    preplannings,
    returnVisits,
    activeAssignments: assignments,
    holidays,
  };
  console.log(JSON.stringify(result, null, 2));
} finally {
  await prisma.$disconnect();
}
