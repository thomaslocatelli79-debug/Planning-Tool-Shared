"use server";

/**
 * Server action delle squadre e della disponibilita' settimanale.
 * Le squadre non vengono mai eliminate: si disattivano, conservando lo storico.
 */
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireActionUser } from "@/lib/auth/guard";
import { isInstallerRole } from "@/lib/domain/enums";
import { can } from "@/lib/domain/permissions";
import { AVAILABILITY_STATUS_LABELS } from "@/lib/domain/labels";
import { teamColorFromCode } from "@/lib/domain/team-color";
import { parseListInput } from "@/lib/utils/list";
import { weekKey as computeWeekKey, formatDay } from "@/lib/utils/dates";
import {
  actionOk,
  AppError,
  NotFoundError,
  PermissionError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { recordAudit } from "@/lib/services/audit";
import { notifyCompanySide, notifyUsers } from "@/lib/services/notifications";
import {
  availabilityRowSchema,
  formToObject,
  installerAvailabilitySchema,
  teamSchema,
} from "@/lib/validation/schemas";
import {
  availabilityStatusForAction,
  confirmImpactRequired,
  installerAvailabilityAuditSummary,
  operationalConflictReason,
  type InstallerAvailabilityAction,
} from "@/lib/domain/installer-availability";
import type { Prisma } from "@prisma/client";

function refresh(): void {
  revalidatePath("/squadre");
  revalidatePath("/disponibilita");
  revalidatePath("/calendario");
  revalidatePath("/dashboard");
  revalidatePath("/planning");
  revalidatePath("/notifiche");
}

export async function saveTeamAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("squadre.gestisci");
    const data = teamSchema.parse(formToObject(formData));
    const createNewSupplier =
      !data.teamId && (!data.supplierId || data.supplierId === "__new__");

    // L'Installatore puo' gestire solo le squadre del proprio fornitore.
    if (isInstallerRole(user.role)) {
      if (createNewSupplier) {
        throw new PermissionError(
          "Only the company can create a new supplier.",
        );
      }
      if (!user.supplierId || data.supplierId !== user.supplierId) {
        throw new PermissionError(
          "You can manage only the crews of your supplier.",
        );
      }
    }

    if (createNewSupplier && !can(user.role, "fornitori.gestisci")) {
      throw new PermissionError(
        "You do not have permission to create a new supplier.",
      );
    }

    let createdSupplier = false;

    await prisma.$transaction(async (tx) => {
      let supplierId = data.supplierId ?? "";

      if (createNewSupplier) {
        const supplierCode = (data.newSupplierCode ?? "")
          .trim()
          .toUpperCase()
          .replace(/\s+/g, "");
        const supplierName = (data.newSupplierName ?? "").trim();
        const duplicateSupplier = await tx.supplier.findUnique({
          where: { code: supplierCode },
        });
        if (duplicateSupplier) {
          throw new AppError(
            `Supplier code ${supplierCode} is already in use.`,
            { fieldErrors: { newSupplierCode: "Code already in use." } },
          );
        }
        const supplier = await tx.supplier.create({
          data: {
            code: supplierCode,
            name: supplierName,
            city: data.baseCity,
            province: data.province,
            region: data.region,
            contactName: data.leadName,
            phone: data.phone ?? null,
            defaultBaseLocation: data.baseCity,
            defaultTeamCount: 1,
            defaultTechniciansPerTeam: data.defaultTechnicians,
            isActive: true,
            status: "ATTIVO",
            createdById: user.id,
          },
        });
        supplierId = supplier.id;
        createdSupplier = true;
        await recordAudit(tx, {
          userId: user.id,
          userLabel: user.fullName,
          action: "CREAZIONE_FORNITORE",
          entity: "Supplier",
          entityId: supplier.id,
          entityLabel: supplier.code,
          summary: `Nuovo fornitore ${supplier.code} - ${supplier.name}`,
        });
      }

      const payload = {
        code: data.code,
        name: data.name,
        supplierId,
        defaultTechnicians: data.defaultTechnicians,
        leadName: data.leadName,
        phone: data.phone ?? null,
        baseCity: data.baseCity,
        province: data.province,
        region: data.region,
        macroArea: data.macroArea,
        skills: parseListInput(data.skills ?? ""),
        productTypes: parseListInput(data.productTypes ?? ""),
        notes: data.notes ?? null,
        isActive: data.isActive,
        status: data.isActive ? "ATTIVA" : "NON_ATTIVA",
        deactivatedAt: data.isActive ? null : new Date(),
        deactivationReason: data.isActive
          ? null
          : (data.deactivationReason ?? null),
      };

      if (data.teamId) {
        const existing = await tx.team.findFirst({
          where: { id: data.teamId, deletedAt: null },
        });
        if (!existing) throw new NotFoundError("The crew no longer exists.");
        // Anti-IDOR: l'Installatore non puo' "rubare" una squadra altrui
        // aggiornandola con il proprio supplierId.
        if (
          isInstallerRole(user.role) &&
          user.supplierId &&
          existing.supplierId !== user.supplierId
        ) {
          throw new PermissionError(
            "You can manage only the crews of your supplier.",
          );
        }
        if (existing.code !== data.code) {
          const duplicate = await tx.team.findUnique({
            where: { code: data.code },
          });
          if (duplicate) {
            throw new AppError(`Crew code ${data.code} is already in use.`, {
              fieldErrors: { code: "Code already in use." },
            });
          }
        }
        await tx.team.update({
          where: { id: existing.id },
          data: { ...payload, color: existing.color },
        });
        await recordAudit(tx, {
          userId: user.id,
          userLabel: user.fullName,
          action: "MODIFICA_SQUADRA",
          entity: "Team",
          entityId: existing.id,
          entityLabel: data.code,
          summary: data.isActive
            ? `Squadra ${data.code} aggiornata`
            : `Squadra ${data.code} disattivata`,
        });
      } else {
        const duplicate = await tx.team.findUnique({
          where: { code: data.code },
        });
        if (duplicate) {
          throw new AppError(`Crew code ${data.code} is already in use.`, {
            fieldErrors: { code: "Code already in use." },
          });
        }
        const created = await tx.team.create({
          data: {
            ...payload,
            color: teamColorFromCode(data.code),
            createdById: user.id,
          },
        });
        await recordAudit(tx, {
          userId: user.id,
          userLabel: user.fullName,
          action: "CREAZIONE_SQUADRA",
          entity: "Team",
          entityId: created.id,
          entityLabel: created.code,
          summary: createdSupplier
            ? `Nuovo fornitore e squadra ${created.code} - ${created.name}`
            : `Nuova squadra ${created.code} - ${created.name}`,
        });
      }
    });

    refresh();
    revalidatePath("/fornitori");
    if (createdSupplier) {
      return actionOk("Supplier and crew created.");
    }
    return actionOk(data.isActive ? "Crew saved." : "Crew deactivated.");
  } catch (error) {
    return toActionResult(error);
  }
}

/**
 * Salvataggio rapido della disponibilita' settimanale di una squadra.
 * Una riga per settimana: se esiste viene aggiornata, altrimenti creata.
 */
export async function saveAvailabilityAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("disponibilita.aggiorna");
    const data = availabilityRowSchema.parse(formToObject(formData));

    const team = await prisma.team.findFirst({
      where: { id: data.teamId, deletedAt: null },
    });
    if (!team) throw new NotFoundError("The crew no longer exists.");
    if (
      isInstallerRole(user.role) &&
      (!user.supplierId || team.supplierId !== user.supplierId)
    ) {
      throw new PermissionError("You can update only the crews of your supplier.");
    }

    const key = data.weekKey || computeWeekKey(data.startDate);

    const payload = {
      startDate: data.startDate,
      endDate: data.endDate,
      status: data.status,
      technicians:
        data.status === "NON_DISPONIBILE"
          ? 0
          : data.technicians > 0
            ? data.technicians
            : team.defaultTechnicians,
      reason: data.reason ?? null,
      departureLocation: data.departureLocation ?? null,
      returnDate: data.returnDate ?? null,
      preferredArea: data.preferredArea ?? null,
      notes: data.notes ?? null,
      weekKey: key,
    };

    await prisma.$transaction(async (tx) => {
      const existing = await tx.teamAvailability.findFirst({
        where: { teamId: team.id, weekKey: key, deletedAt: null },
      });

      if (existing) {
        await tx.teamAvailability.update({ where: { id: existing.id }, data: payload });
      } else {
        await tx.teamAvailability.create({
          data: { ...payload, teamId: team.id, createdById: user.id },
        });
      }

      const action: InstallerAvailabilityAction =
        data.status === "NON_DISPONIBILE" ? "INDISPONIBILE" : "ATTIVA";
      await applyOperationalConflictSideEffects(tx, {
        teamId: team.id,
        teamCode: team.code,
        teamName: team.name,
        startDate: data.startDate,
        endDate: data.endDate,
        weekKey: key,
        action,
        actorUserId: user.id,
        actorLabel: user.fullName,
      });

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "AGGIORNAMENTO_DISPONIBILITA",
        entity: "TeamAvailability",
        entityId: team.id,
        entityLabel: `${team.code} - ${key}`,
        summary: `${team.code} settimana ${key}: ${AVAILABILITY_STATUS_LABELS[data.status]} (${payload.technicians} tecnici)`,
      });

      if (data.status !== "DISPONIBILE") {
        await notifyCompanySide(tx, {
          excludeUserId: user.id,
          payload: {
            type: "CAPACITA_SQUADRA_MODIFICATA",
            title: `Capacita' aggiornata: ${team.code}`,
            body: `Settimana ${key}: ${AVAILABILITY_STATUS_LABELS[data.status]}${data.reason ? ` - ${data.reason}` : ""}.`,
            severity: "AVVISO",
            link: "/disponibilita",
          },
        });
      }
    });

    refresh();
    return actionOk(`Availability saved for week ${key}.`);
  } catch (error) {
    return toActionResult(error);
  }
}

type ImpactedRow = {
  id: string;
  projectId: string;
  startDate: Date;
  endDate: Date;
  project: { id: string; code: string; plannerId: string | null };
};

async function loadImpactedAllocations(
  client: Prisma.TransactionClient | typeof prisma,
  params: { teamId: string; startDate: Date; endDate: Date },
): Promise<ImpactedRow[]> {
  return client.planningAssignment.findMany({
    where: {
      teamId: params.teamId,
      status: "ATTIVA",
      deletedAt: null,
      startDate: { lte: params.endDate },
      endDate: { gte: params.startDate },
      project: {
        deletedAt: null,
        status: { notIn: ["ANNULLATA", "ARCHIVIATA"] },
      },
    },
    select: {
      id: true,
      projectId: true,
      startDate: true,
      endDate: true,
      project: { select: { id: true, code: true, plannerId: true } },
    },
  });
}

async function applyOperationalConflictSideEffects(
  tx: Prisma.TransactionClient,
  params: {
    teamId: string;
    teamCode: string;
    teamName: string;
    startDate: Date;
    endDate: Date;
    weekKey: string;
    action: InstallerAvailabilityAction;
    actorUserId: string;
    actorLabel: string;
  },
): Promise<ImpactedRow[]> {
  const impacted = await loadImpactedAllocations(tx, params);
  const reason = operationalConflictReason({
    action: params.action,
    weekKey: params.weekKey,
  });

  if (params.action === "ATTIVA") {
    await tx.planningAssignment.updateMany({
      where: {
        teamId: params.teamId,
        status: "ATTIVA",
        deletedAt: null,
        operationalConflict: true,
        startDate: { lte: params.endDate },
        endDate: { gte: params.startDate },
      },
      data: {
        operationalConflict: false,
        operationalConflictReason: null,
        operationalConflictAt: null,
      },
    });
    await tx.notification.updateMany({
      where: {
        type: "TEAM_INDISPONIBILE",
        completedAt: null,
        link: `/planning?team=${params.teamId}`,
      },
      data: { completedAt: new Date(), isRead: true, readAt: new Date() },
    });
    return impacted;
  }

  if (impacted.length === 0) return impacted;

  await tx.planningAssignment.updateMany({
    where: { id: { in: impacted.map((row) => row.id) } },
    data: {
      operationalConflict: true,
      operationalConflictReason: reason,
      operationalConflictAt: new Date(),
    },
  });

  const plannerIds = [
    ...new Set(impacted.map((row) => row.project.plannerId).filter(Boolean)),
  ] as string[];
  const list = impacted
    .map((row) => `- ${row.project.code} – ${formatDay(row.startDate)}`)
    .join("\n");
  const title = `Team ${params.teamCode} è stato reso indisponibile dall'installatore e impatta ${impacted.length} attivit${impacted.length === 1 ? "à" : "à"} pianificat${impacted.length === 1 ? "a" : "e"}.`;
  const body = `${params.teamCode} — ${params.teamName}.\n${list}\nLe commesse non sono state spostate: usa CAMBIA PLANNING.`;

  if (plannerIds.length > 0) {
    await notifyUsers(tx, plannerIds, {
      type: "TEAM_INDISPONIBILE",
      title,
      body,
      severity: "BLOCCO",
      category: "AZIONE_RICHIESTA",
      priority: "ALTA",
      projectId: impacted[0]?.projectId ?? null,
      link: `/planning?team=${params.teamId}`,
    });
  }

  await notifyCompanySide(tx, {
    excludeUserId: params.actorUserId,
    payload: {
      type: "TEAM_INDISPONIBILE",
      title,
      body,
      severity: "AVVISO",
      category: "AZIONE_RICHIESTA",
      projectId: impacted[0]?.projectId ?? null,
      link: "/planning",
    },
  });

  return impacted;
}

export async function previewInstallerAvailabilityAction(input: unknown) {
  try {
    const user = await requireActionUser("disponibilita.aggiorna");
    const data = installerAvailabilitySchema.parse(input);
    const team = await prisma.team.findFirst({
      where: { id: data.teamId, deletedAt: null },
    });
    if (!team) throw new NotFoundError("The crew no longer exists.");
    if (
      isInstallerRole(user.role) &&
      (!user.supplierId || team.supplierId !== user.supplierId)
    ) {
      throw new PermissionError("You can update only the crews of your supplier.");
    }
    const impacted = await loadImpactedAllocations(prisma, {
      teamId: team.id,
      startDate: data.startDate,
      endDate: data.endDate,
    });
    return {
      ok: true as const,
      impacted: impacted.map((row) => ({
        projectCode: row.project.code,
        date: formatDay(row.startDate),
      })),
    };
  } catch (error) {
    const result = toActionResult(error);
    return { ok: false as const, error: result.message };
  }
}

export async function setInstallerTeamAvailabilityAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("disponibilita.aggiorna");
    const data = installerAvailabilitySchema.parse(formToObject(formData));
    const team = await prisma.team.findFirst({
      where: { id: data.teamId, deletedAt: null },
    });
    if (!team) throw new NotFoundError("The crew no longer exists.");
    if (
      isInstallerRole(user.role) &&
      (!user.supplierId || team.supplierId !== user.supplierId)
    ) {
      throw new PermissionError("You can update only the crews of your supplier.");
    }

    const key = data.weekKey || computeWeekKey(data.startDate);
    const previous = team.isActive ? "ATTIVA" : "DISATTIVA";
    const impacted = await loadImpactedAllocations(prisma, {
      teamId: team.id,
      startDate: data.startDate,
      endDate: data.endDate,
    });

    if (
      confirmImpactRequired({ action: data.action, impactedCount: impacted.length }) &&
      data.confirmImpact !== "1" &&
      data.confirmImpact !== "true"
    ) {
      const list = impacted
        .map((row) => `- ${row.project.code} – ${formatDay(row.startDate)}`)
        .join("\n");
      throw new AppError(
        `This change affects ${impacted.length} already planned ${impacted.length === 1 ? "activity" : "activities"}:\n${list}\n\nThe projects will not be moved. Confirm to mark the conflict.`,
        { code: "CONFERMA_IMPATTO_RICHIESTA" },
      );
    }

    const availStatus = availabilityStatusForAction(data.action);

    await prisma.$transaction(async (tx) => {
      if (data.action === "DISATTIVA") {
        await tx.team.update({
          where: { id: team.id },
          data: {
            isActive: false,
            status: "NON_ATTIVA",
            deactivatedAt: new Date(),
            deactivationReason: data.reason ?? "Disattivata dall'installatore",
          },
        });
      } else if (data.action === "ATTIVA" && !team.isActive) {
        await tx.team.update({
          where: { id: team.id },
          data: {
            isActive: true,
            status: "ATTIVA",
            deactivatedAt: null,
            deactivationReason: null,
          },
        });
      }

      const payload = {
        startDate: data.startDate,
        endDate: data.endDate,
        status: availStatus,
        technicians: data.action === "ATTIVA" ? team.defaultTechnicians : 0,
        reason: data.reason ?? null,
        weekKey: key,
      };
      const existing = await tx.teamAvailability.findFirst({
        where: { teamId: team.id, weekKey: key, deletedAt: null },
      });
      if (existing) {
        await tx.teamAvailability.update({ where: { id: existing.id }, data: payload });
      } else {
        await tx.teamAvailability.create({
          data: { ...payload, teamId: team.id, createdById: user.id },
        });
      }

      const marked = await applyOperationalConflictSideEffects(tx, {
        teamId: team.id,
        teamCode: team.code,
        teamName: team.name,
        startDate: data.startDate,
        endDate: data.endDate,
        weekKey: key,
        action: data.action,
        actorUserId: user.id,
        actorLabel: user.fullName,
      });

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "INSTALLER_TEAM_AVAILABILITY",
        entity: "Team",
        entityId: team.id,
        entityLabel: team.code,
        summary: installerAvailabilityAuditSummary({
          teamCode: team.code,
          weekKey: key,
          previous,
          next: data.action,
          impactedCount: marked.length,
        }),
        details: {
          supplierId: team.supplierId,
          userId: user.id,
          teamId: team.id,
          previous,
          next: data.action,
          weekKey: key,
          startDate: data.startDate.toISOString(),
          endDate: data.endDate.toISOString(),
          allocationIds: marked.map((row) => row.id),
          allocationCount: marked.length,
        },
      });
    });

    refresh();
    if (data.action === "INDISPONIBILE" && impacted.length > 0) {
      return actionOk(
        "Unavailability confirmed. The projects stay in place and the Planner has been notified.",
      );
    }
    if (data.action === "DISATTIVA") {
      return actionOk("Crew deactivated. The official planning was not moved.");
    }
    return actionOk("Availability updated.");
  } catch (error) {
    return toActionResult(error);
  }
}
