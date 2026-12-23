/**
 * Accesso controllato a una singola commessa.
 * L'Installatore puo' operare solo sulle commesse del proprio fornitore.
 */
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/guard";
import { canAccessProjectOrAssignedReturn } from "@/lib/security/scope";
import { NotFoundError, PermissionError } from "@/lib/errors";

export async function loadProjectForUser(user: CurrentUser, projectId: string) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null },
  });
  if (!project) throw new NotFoundError("The project no longer exists.");

  if (
    !(await canAccessProjectOrAssignedReturn(
      { id: user.id, role: user.role, supplierId: user.supplierId },
      { id: project.id, supplierId: project.supplierId },
    ))
  ) {
    throw new PermissionError("This project is not visible to your profile.");
  }
  return project;
}

/** Path da invalidare dopo mutazioni commessa (DP-02). */
export const REFRESH_PROJECT_PAGE_PATHS = [
  "/dashboard",
  "/commesse",
  "/calendario",
  "/planning",
  "/da-fare",
  "/notifiche",
  "/proposte",
  "/problemi",
  "/kpi",
] as const;

/** Aggiorna le pagine che mostrano i dati della commessa. */
export function refreshProjectPages(projectId: string): void {
  for (const path of REFRESH_PROJECT_PAGE_PATHS) {
    revalidatePath(path);
  }
  revalidatePath(`/commesse/${projectId}`);
}
