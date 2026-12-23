/**
 * Scope di sicurezza centralizzato multi-fornitore.
 * Tutte le query e le Server Action che coinvolgono Installatori devono
 * passare da queste funzioni — non filtrare solo nel frontend.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { Role } from "@/lib/domain/enums";
import { isInstallerRole } from "@/lib/domain/enums";
import {
  buildSupplierWhereClause,
  can,
  canSeeInternalComments,
  canSeeProject,
  canSeeTeam,
  type Permission,
  type ScopedUser,
} from "@/lib/domain/permissions";
import { PermissionError } from "@/lib/errors";
import { recordAudit } from "@/lib/services/audit";

export type AuthUser = ScopedUser & {
  email?: string;
  fullName?: string;
  sessionId?: string;
};

function userLabel(user: AuthUser): string {
  return user.fullName ?? user.email ?? user.id;
}

export function requireAuthenticatedUser(user: AuthUser | null | undefined): AuthUser {
  if (!user) {
    throw new PermissionError("Your session has expired. Sign in again.");
  }
  return user;
}

export function requireRole(user: AuthUser, roles: Role[]): AuthUser {
  requireAuthenticatedUser(user);
  if (!roles.includes(user.role)) {
    throw new PermissionError();
  }
  return user;
}

/**
 * Per Installatori: impone supplierId di sessione.
 * Tentativi di forzare un altro supplierId → 403 + audit.
 */
export async function requireSupplierScope(
  user: AuthUser,
  requestedSupplierId?: string | null,
): Promise<string | null> {
  requireAuthenticatedUser(user);

  if (!isInstallerRole(user.role)) {
    return requestedSupplierId ?? null;
  }

  if (!user.supplierId) {
    await recordAudit(prisma, {
      userId: user.id,
      userLabel: userLabel(user),
      action: "ACCESSO_NEGATO",
      entity: "Supplier",
      summary: "Installatore senza fornitore associato",
      status: "NEGATO",
    });
    throw new PermissionError("The Installer account is not linked to a supplier.");
  }

  if (
    requestedSupplierId &&
    requestedSupplierId !== user.supplierId &&
    requestedSupplierId !== ""
  ) {
    await recordAudit(prisma, {
      userId: user.id,
      userLabel: userLabel(user),
      action: "ACCESSO_NEGATO",
      entity: "Supplier",
      entityId: requestedSupplierId,
      summary: "Tentativo di accesso cross-fornitore bloccato",
      details: {
        requestedSupplierId,
        sessionSupplierId: user.supplierId,
      },
      status: "NEGATO",
    });
    throw new PermissionError();
  }

  return user.supplierId;
}

export async function installerHasAssignedReturnVisit(
  user: AuthUser,
  projectId: string | undefined,
): Promise<boolean> {
  if (!isInstallerRole(user.role) || !user.supplierId || !projectId) return false;
  const visit = await prisma.returnVisit.findFirst({
    where: {
      projectId,
      deletedAt: null,
      status: { not: "ANNULLATO" },
      OR: [{ supplierId: user.supplierId }, { team: { supplierId: user.supplierId } }],
    },
    select: { id: true },
  });
  return Boolean(visit);
}

export async function canAccessProjectOrAssignedReturn(
  user: AuthUser,
  project: { id?: string; supplierId: string | null },
): Promise<boolean> {
  if (canSeeProject(user, project)) return true;
  return installerHasAssignedReturnVisit(user, project.id);
}

export async function assertProjectVisibleToUser(
  user: AuthUser,
  project: { id?: string; supplierId: string | null; code?: string },
): Promise<void> {
  if (!(await canAccessProjectOrAssignedReturn(user, project))) {
    await recordAudit(prisma, {
      userId: user.id,
      userLabel: userLabel(user),
      action: "ACCESSO_NEGATO",
      entity: "Project",
      entityId: project.id,
      entityLabel: project.code,
      summary: "Tentativo di accesso a commessa di altro fornitore",
      status: "NEGATO",
    });
    throw new PermissionError();
  }
}

export async function assertTeamVisibleToUser(
  user: AuthUser,
  team: { id?: string; supplierId: string; code?: string },
): Promise<void> {
  if (!canSeeTeam(user, team)) {
    await recordAudit(prisma, {
      userId: user.id,
      userLabel: userLabel(user),
      action: "ACCESSO_NEGATO",
      entity: "Team",
      entityId: team.id,
      entityLabel: team.code,
      summary: "Tentativo di accesso a squadra di altro fornitore",
      status: "NEGATO",
    });
    throw new PermissionError();
  }
}

export async function assertPlanningVisibleToUser(
  user: AuthUser,
  planning: { supplierId: string | null; projectId?: string },
): Promise<void> {
  await assertProjectVisibleToUser(user, {
    id: planning.projectId,
    supplierId: planning.supplierId,
  });
}

export function assertPermission(user: AuthUser, permission: Permission): void {
  if (!can(user.role, permission)) throw new PermissionError();
}

/** Clausola commenti: gli Installatori non vedono mai i commenti interni. */
export function commentVisibilityFilter(user: AuthUser): Prisma.CommentWhereInput {
  if (canSeeInternalComments(user.role)) return { deletedAt: null };
  return {
    deletedAt: null,
    visibility: "CONDIVISO_FORNITORE",
  };
}

export function supplierScopedProjectWhere(
  user: AuthUser,
  extra: Prisma.ProjectWhereInput = {},
): Prisma.ProjectWhereInput {
  const scope = buildSupplierWhereClause(user);
  return {
    deletedAt: null,
    ...(scope.supplierId ? { supplierId: scope.supplierId } : {}),
    ...extra,
  };
}

export function supplierScopedTeamWhere(
  user: AuthUser,
  extra: Prisma.TeamWhereInput = {},
): Prisma.TeamWhereInput {
  const scope = buildSupplierWhereClause(user);
  return {
    deletedAt: null,
    ...(scope.supplierId ? { supplierId: scope.supplierId } : {}),
    ...extra,
  };
}

/** Verifica che fornitore e utente siano attivi (login / sessioni). */
export async function assertSupplierActive(
  supplierId: string | null | undefined,
): Promise<void> {
  if (!supplierId) return;
  const supplier = await prisma.supplier.findFirst({
    where: { id: supplierId, deletedAt: null },
    select: { isActive: true, status: true },
  });
  if (!supplier || !supplier.isActive || supplier.status === "DISATTIVATO") {
    throw new PermissionError("Supplier is not active.");
  }
}

export { buildSupplierWhereClause, canSeeProject, canSeeTeam };
