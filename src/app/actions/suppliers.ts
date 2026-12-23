"use server";

/**
 * Anagrafica fornitori (subappaltatori / installatori).
 * Cancellazione fisica solo se non c'è storico; altrimenti solo disattivazione.
 */
import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireActionUser } from "@/lib/auth/guard";
import { teamColorFromCode } from "@/lib/domain/team-color";
import { PROVINCES, macroAreaOfProvince } from "@/lib/domain/geo";
import {
  actionOk,
  AppError,
  NotFoundError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { recordAudit } from "@/lib/services/audit";
import { formToObject, supplierSchema } from "@/lib/validation/schemas";

function refresh(): void {
  revalidatePath("/fornitori");
  revalidatePath("/squadre");
  revalidatePath("/utenti");
  revalidatePath("/planning");
  revalidatePath("/personalizzazione");
}

async function supplierHistoryReasons(
  tx: Prisma.TransactionClient,
  supplierId: string,
): Promise<string[]> {
  const reasons: string[] = [];
  const projects = await tx.project.count({ where: { supplierId } });
  if (projects > 0) reasons.push(`${projects} linked projects`);
  const users = await tx.user.count({
    where: { supplierId, deletedAt: null },
  });
  if (users > 0) reasons.push(`${users} users`);
  const returns = await tx.returnVisit.count({ where: { supplierId } });
  if (returns > 0) reasons.push(`${returns} return visits`);
  const installations = await tx.installationQuantity.count({ where: { supplierId } });
  if (installations > 0) reasons.push(`${installations} installation quantities`);
  const pres = await tx.preplanning.count({ where: { supplierId } });
  if (pres > 0) reasons.push(`${pres} preplannings`);
  const teams = await tx.team.findMany({
    where: { supplierId },
    select: { id: true, code: true },
  });
  if (teams.length > 0) {
    const teamIds = teams.map((t) => t.id);
    const assignments = await tx.planningAssignment.count({
      where: { teamId: { in: teamIds } },
    });
    if (assignments > 0) reasons.push(`${assignments} historical assignments`);
    const issues = await tx.issue.count({
      where: { teamId: { in: teamIds } },
    });
    if (issues > 0) reasons.push(`${issues} issues`);
  }
  return reasons;
}

export async function archiveSupplierAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("fornitori.gestisci");
    const supplierId = String(formData.get("supplierId") || "");
    if (!supplierId) throw new AppError("Supplier not specified.");

    await prisma.$transaction(async (tx) => {
      const existing = await tx.supplier.findFirst({
        where: { id: supplierId, deletedAt: null },
      });
      if (!existing) throw new NotFoundError("The supplier no longer exists.");
      await tx.supplier.update({
        where: { id: existing.id },
        data: { isActive: false, status: "DISATTIVO" },
      });
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "MODIFICA_FORNITORE",
        entity: "Supplier",
        entityId: existing.id,
        entityLabel: existing.code,
        summary: `Fornitore ${existing.code} disattivato (storico conservato)`,
      });
    });
    refresh();
    return actionOk("Supplier deactivated. The history remains visible on existing records.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deleteSupplierAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("fornitori.gestisci");
    const supplierId = String(formData.get("supplierId") || "");
    const confirm = String(formData.get("confirm") || "");
    if (!supplierId) throw new AppError("Supplier not specified.");
    if (confirm !== "CANCELLA") {
      throw new AppError("Confirm the deletion. The request was refused.");
    }

    await prisma.$transaction(async (tx) => {
      const existing = await tx.supplier.findFirst({
        where: { id: supplierId, deletedAt: null },
      });
      if (!existing) throw new NotFoundError("The supplier no longer exists.");

      const reasons = await supplierHistoryReasons(tx, existing.id);
      if (reasons.length > 0) {
        throw new AppError(
          `Cannot delete ${existing.code}: it has operational history (${reasons.join(", ")}). Use Deactivate to archive it without destroying the data.`,
          { code: "SUPPLIER_HAS_HISTORY" },
        );
      }

      await tx.teamAvailability.deleteMany({
        where: { team: { supplierId: existing.id } },
      });
      await tx.team.deleteMany({ where: { supplierId: existing.id } });
      await tx.supplier.delete({ where: { id: existing.id } });

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "MODIFICA_FORNITORE",
        entity: "Supplier",
        entityId: existing.id,
        entityLabel: existing.code,
        summary: `Fornitore ${existing.code} cancellato (nessuno storico operativo)`,
      });
    });

    refresh();
    return actionOk("Supplier deleted.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function saveSupplierAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("fornitori.gestisci");
    const data = supplierSchema.parse(formToObject(formData));

    const province = data.province?.toUpperCase() ?? null;
    const region = province && PROVINCES[province] ? PROVINCES[province].region : null;

    let createdTeamCode: string | null = null;

    await prisma.$transaction(async (tx) => {
      if (data.supplierId) {
        const existing = await tx.supplier.findFirst({
          where: { id: data.supplierId, deletedAt: null },
        });
        if (!existing) throw new NotFoundError("The supplier no longer exists.");

        if (existing.code !== data.code) {
          const duplicate = await tx.supplier.findUnique({
            where: { code: data.code },
          });
          if (duplicate) {
            throw new AppError(`Supplier code ${data.code} is already in use.`, {
              fieldErrors: { code: "Code already in use." },
            });
          }
        }

        await tx.supplier.update({
          where: { id: existing.id },
          data: {
            code: data.code,
            name: data.name,
            city: data.city ?? null,
            province,
            region,
            contactName: data.contactName ?? null,
            phone: data.phone ?? null,
            email: data.email ?? null,
            notes: data.notes ?? null,
            defaultBaseLocation: data.city ?? null,
            defaultTechniciansPerTeam: data.defaultTechniciansPerTeam,
            isActive: data.isActive,
            status: data.isActive ? "ATTIVO" : "DISATTIVO",
          },
        });

        await recordAudit(tx, {
          userId: user.id,
          userLabel: user.fullName,
          action: "MODIFICA_FORNITORE",
          entity: "Supplier",
          entityId: existing.id,
          entityLabel: data.code,
          summary: data.isActive
            ? `Fornitore ${data.code} aggiornato`
            : `Fornitore ${data.code} disattivato`,
        });
      } else {
        const duplicate = await tx.supplier.findUnique({
          where: { code: data.code },
        });
        if (duplicate) {
          throw new AppError(`Supplier code ${data.code} is already in use.`, {
            fieldErrors: { code: "Code already in use." },
          });
        }

        const created = await tx.supplier.create({
          data: {
            code: data.code,
            name: data.name,
            city: data.city ?? null,
            province,
            region,
            contactName: data.contactName ?? null,
            phone: data.phone ?? null,
            email: data.email ?? null,
            notes: data.notes ?? null,
            defaultBaseLocation: data.city ?? null,
            defaultTeamCount: data.createFirstTeam ? 1 : 0,
            defaultTechniciansPerTeam: data.defaultTechniciansPerTeam,
            isActive: data.isActive,
            status: data.isActive ? "ATTIVO" : "DISATTIVO",
            createdById: user.id,
          },
        });

        await recordAudit(tx, {
          userId: user.id,
          userLabel: user.fullName,
          action: "CREAZIONE_FORNITORE",
          entity: "Supplier",
          entityId: created.id,
          entityLabel: created.code,
          summary: `Nuovo fornitore ${created.code} - ${created.name}`,
        });

        if (data.createFirstTeam) {
          const teamCode = (
            data.teamCode?.trim() || `${data.code}-T01`
          ).toUpperCase();
          const teamName = data.teamName?.trim() || "Squadra 1";
          const leadName =
            data.leadName?.trim() ||
            data.contactName?.trim() ||
            data.name;

          const teamDup = await tx.team.findUnique({ where: { code: teamCode } });
          if (teamDup) {
            throw new AppError(
              `Crew code ${teamCode} is already in use. Choose another one.`,
              { fieldErrors: { teamCode: "Crew code already in use." } },
            );
          }

          if (!data.city?.trim() || !province) {
            const fieldErrors: Record<string, string> = {};
            if (!data.city?.trim()) {
              fieldErrors.city = "The base city is required with the first crew.";
            }
            if (!province) {
              fieldErrors.province = "The province is required with the first crew.";
            }
            throw new AppError(
              "To create the first crew as well, enter the base city and province.",
              { fieldErrors },
            );
          }

          const provInfo = PROVINCES[province];
          const macro = macroAreaOfProvince(province) ?? "CENTRO";

          const team = await tx.team.create({
            data: {
              code: teamCode,
              name: teamName,
              supplierId: created.id,
              defaultTechnicians: data.defaultTechniciansPerTeam,
              leadName,
              phone: data.phone ?? null,
              baseCity: data.city.trim(),
              province,
              region: provInfo?.region ?? region ?? "Italia",
              macroArea: macro,
              skills: "",
              productTypes: "",
              color: teamColorFromCode(teamCode),
              isActive: true,
              status: "ATTIVA",
              createdById: user.id,
            },
          });
          createdTeamCode = teamCode;

          await recordAudit(tx, {
            userId: user.id,
            userLabel: user.fullName,
            action: "CREAZIONE_SQUADRA",
            entity: "Team",
            entityId: team.id,
            entityLabel: teamCode,
            summary: `Prima squadra ${teamCode} creata con fornitore ${data.code}`,
          });
        }
      }
    });

    refresh();
    if (createdTeamCode) {
      return actionOk(
        `Supplier created with crew ${createdTeamCode}. You can plan now.`,
      );
    }
    return actionOk(
      data.supplierId
        ? data.isActive
          ? "Supplier saved."
          : "Supplier deactivated."
        : "Supplier created. Add at least one crew in Crews.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}
