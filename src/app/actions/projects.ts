"use server";

/**
 * Server action delle commesse: creazione, modifica, stato, duplicazione,
 * dati tecnici, righe prodotto e commenti.
 * Ogni azione verifica ruolo e visibilita' lato server.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireActionUser } from "@/lib/auth/guard";
import { canSeeProject } from "@/lib/domain/permissions";
import { buildMapsUrl } from "@/lib/domain/geo";
import { PROJECT_STATUS_LABELS } from "@/lib/domain/labels";
import { asProjectStatus } from "@/lib/domain/coerce";
import { canSetStatus, canTransition } from "@/lib/domain/workflow";
import {
  actionOk,
  AppError,
  assertVersion,
  ConcurrencyError,
  NotFoundError,
  PermissionError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { recordAudit } from "@/lib/services/audit";
import {
  parseOfferedProductCodes,
  parsePlannedProductForm,
  syncPlannedProductLines,
} from "@/lib/services/planned-products";
import { createReadinessChecklist } from "@/lib/services/projects";
import { recomputeProjectDerived } from "@/lib/services/project-context";
import {
  commentSchema,
  deleteProjectSchema,
  duplicateProjectSchema,
  formToObject,
  productLineDeleteSchema,
  productLineSchema,
  projectSchema,
  projectStatusSchema,
  technicalDataSchema,
} from "@/lib/validation/schemas";

async function loadEditableProject(projectId: string, userSupplierId: string | null, role: string) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null },
  });
  if (!project) throw new NotFoundError("The project no longer exists.");
  if (
    !canSeeProject(
      { id: "", role: role as never, supplierId: userSupplierId },
      { supplierId: project.supplierId },
    )
  ) {
    throw new PermissionError("This project is not visible to your profile.");
  }
  return project;
}

function refreshProject(projectId: string): void {
  revalidatePath("/commesse");
  revalidatePath(`/commesse/${projectId}`);
  revalidatePath("/dashboard");
  revalidatePath("/calendario");
  revalidatePath("/planning");
  revalidatePath("/da-fare");
  revalidatePath("/problemi");
}

export async function createProjectAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  let createdId: string | null = null;

  try {
    const user = await requireActionUser("commesse.crea");
    const data = projectSchema.parse(formToObject(formData));

    const existing = await prisma.project.findUnique({ where: { code: data.code } });
    if (existing) {
      throw new AppError(
        `Project code ${data.code} is already in use. Choose another one.`,
        { code: "CODICE_DUPLICATO", fieldErrors: { code: "Code already in use." } },
      );
    }

    if (data.earliestDate && data.latestDate && data.latestDate < data.earliestDate) {
      throw new AppError(
        "The latest acceptable date cannot be earlier than the first available date.",
        { fieldErrors: { latestDate: "The period is not consistent." } },
      );
    }

    const project = await prisma.$transaction(async (tx) => {
      const created = await tx.project.create({
        data: {
          code: data.code,
          title: data.title,
          customerName: data.customerName,
          siteAddress: data.siteAddress,
          zipCode: data.zipCode ?? null,
          city: data.city,
          province: data.province,
          region: data.region,
          macroArea: data.macroArea,
          latitude: data.latitude ?? null,
          longitude: data.longitude ?? null,
          mapsUrl: buildMapsUrl({
            siteAddress: data.siteAddress,
            zipCode: data.zipCode ?? null,
            city: data.city,
            province: data.province,
          }),
          contactName: data.contactName ?? null,
          contactPhone: data.contactPhone ?? null,
          contactEmail: data.contactEmail ?? null,
          plannerId: data.plannerId ?? user.id,
          supplierId: data.supplierId ?? null,
          priority: data.priority,
          customerTargetDate: data.customerTargetDate ?? null,
          earliestDate: data.earliestDate ?? null,
          latestDate: data.latestDate ?? null,
          hasContractConstraint: data.hasContractConstraint,
          description: data.description ?? null,
          externalLink: data.externalLink ?? null,
          status: "DA_COMPLETARE",
          createdById: user.id,
        },
      });

      await createReadinessChecklist(tx, created.id);
      await tx.projectTechnicalData.create({ data: { projectId: created.id } });
      await tx.liftEquipment.create({
        data: {
          projectId: created.id,
          required: false,
          isBlocking: false,
          type: "ALTRO",
          status: "DA_DEFINIRE",
          responsibility: "AZIENDA",
          createdById: user.id,
        },
      });
      await recomputeProjectDerived(tx, created.id);
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "CREAZIONE_COMMESSA",
        entity: "Project",
        entityId: created.id,
        entityLabel: created.code,
        summary: `Created project ${created.code} for ${created.customerName}`,
      });

      return created;
    });

    createdId = project.id;
  } catch (error) {
    return toActionResult(error);
  }

  if (createdId) {
    refreshProject(createdId);
    redirect(`/commesse/${createdId}`);
  }
  return actionOk("Project created.");
}

export async function updateProjectAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("commesse.modifica");
    const projectId = String(formData.get("projectId") ?? "");
    const data = projectSchema.parse(formToObject(formData));

    const project = await loadEditableProject(projectId, user.supplierId, user.role);
    if (data.version == null) throw new ConcurrencyError();
    assertVersion(project.version, data.version);

    if (project.code !== data.code) {
      const duplicate = await prisma.project.findUnique({ where: { code: data.code } });
      if (duplicate) {
        throw new AppError(`Code ${data.code} is already used by another project.`, {
          fieldErrors: { code: "Code already in use." },
        });
      }
    }

    const nextSupplierId = data.supplierId ?? null;
    const supplierChanged = nextSupplierId !== project.supplierId;

    await prisma.$transaction(async (tx) => {
      let assignedTeamId = project.assignedTeamId;
      if (supplierChanged && assignedTeamId) {
        const team = await tx.team.findFirst({
          where: { id: assignedTeamId, deletedAt: null },
          select: { supplierId: true },
        });
        if (!team || (nextSupplierId && team.supplierId !== nextSupplierId)) {
          assignedTeamId = null;
          await tx.planningAssignment.updateMany({
            where: { projectId: project.id, status: "ATTIVA", deletedAt: null },
            data: { status: "SUPERATA", supersededAt: new Date() },
          });
        }
      }

      if (supplierChanged) {
        const openPres = await tx.preplanning.findMany({
          where: {
            projectId: project.id,
            deletedAt: null,
            status: { in: ["BOZZA_PREPLANNING", "PREPLANNED", "DA_CONFERMARE"] },
          },
          select: { id: true, teamId: true },
        });
        for (const pre of openPres) {
          let preTeamId = pre.teamId;
          if (preTeamId) {
            if (!nextSupplierId) {
              preTeamId = null;
            } else {
              const preTeam = await tx.team.findFirst({
                where: { id: preTeamId, deletedAt: null },
                select: { supplierId: true },
              });
              if (!preTeam || preTeam.supplierId !== nextSupplierId) {
                preTeamId = null;
              }
            }
          }
          await tx.preplanning.update({
            where: { id: pre.id },
            data: {
              ...(nextSupplierId ? { supplierId: nextSupplierId } : {}),
              teamId: preTeamId,
            },
          });
        }
      }

      const saved = await tx.project.updateMany({
        where: { id: project.id, version: data.version },
        data: {
          code: data.code,
          title: data.title,
          customerName: data.customerName,
          siteAddress: data.siteAddress,
          zipCode: data.zipCode ?? null,
          city: data.city,
          province: data.province,
          region: data.region,
          macroArea: data.macroArea,
          latitude: data.latitude ?? null,
          longitude: data.longitude ?? null,
          mapsUrl: buildMapsUrl({
            siteAddress: data.siteAddress,
            zipCode: data.zipCode ?? null,
            city: data.city,
            province: data.province,
          }),
          contactName: data.contactName ?? null,
          contactPhone: data.contactPhone ?? null,
          contactEmail: data.contactEmail ?? null,
          plannerId: data.plannerId ?? null,
          supplierId: nextSupplierId,
          assignedTeamId,
          priority: data.priority,
          customerTargetDate: data.customerTargetDate ?? null,
          earliestDate: data.earliestDate ?? null,
          latestDate: data.latestDate ?? null,
          hasContractConstraint: data.hasContractConstraint,
          description: data.description ?? null,
          externalLink: data.externalLink ?? null,
          version: { increment: 1 },
        },
      });
      if (saved.count !== 1) throw new ConcurrencyError();

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "MODIFICA_COMMESSA",
        entity: "Project",
        entityId: project.id,
        entityLabel: data.code,
        summary: supplierChanged
          ? `Updated project record ${data.code} (supplier changed)`
          : `Updated project record ${data.code}`,
      });
    });

    refreshProject(project.id);
    return actionOk("Project updated.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function updateProjectStatusAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("commesse.modifica");
    const data = projectStatusSchema.parse(formToObject(formData));

    const project = await loadEditableProject(data.projectId, user.supplierId, user.role);
    const from = asProjectStatus(project.status);

    if (!canSetStatus(user.role, data.status)) {
      throw new PermissionError(
        "Your role cannot set this status. Ask an Operations Manager.",
      );
    }

    const transition = canTransition(from, data.status);
    if (!transition.allowed) throw new AppError(transition.reason);

    await prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id: project.id },
        data: {
          status: data.status,
          archivedAt: data.status === "ARCHIVIATA" ? new Date() : null,
          version: { increment: 1 },
        },
      });
      await tx.planningRevision.create({
        data: {
          projectId: project.id,
          revisionNumber: project.revisionCount + 1,
          label: `Stato: ${PROJECT_STATUS_LABELS[data.status]}`,
          changeType: "CAMBIO_STATO",
          authorLabel: user.fullName,
          motivation: data.reason ?? null,
          createdById: user.id,
        },
      });
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "CAMBIO_STATO_COMMESSA",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: `Status from "${PROJECT_STATUS_LABELS[from]}" to "${PROJECT_STATUS_LABELS[data.status]}"`,
        details: { motivazione: data.reason ?? null },
      });
    });

    refreshProject(project.id);
    return actionOk(`Status updated: ${PROJECT_STATUS_LABELS[data.status]}.`);
  } catch (error) {
    return toActionResult(error);
  }
}

export async function updateTechnicalDataAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("tecnici.modifica");
    const data = technicalDataSchema.parse(formToObject(formData));
    const project = await loadEditableProject(data.projectId, user.supplierId, user.role);
    const activities = formData.getAll("activities").map(String);
    if (activities.includes("ALTRO") && !data.activitiesOtherText?.trim()) {
      throw new AppError('Fill in "Other" for the requested activities.');
    }

    const payload = {
      totalProducts: data.totalProducts ?? null,
      mainProductType: data.mainProductType ?? null,
      quantitiesNote: data.quantitiesNote ?? null,
      dimensionsNote: data.dimensionsNote ?? null,
      handlingComplexity: data.handlingComplexity ?? null,
      installationType: data.installationType ?? null,
      technicalDefinitionType: data.technicalDefinitionType ?? null,
      activitiesRequestedJson: activities,
      activitiesOtherText: activities.includes("ALTRO")
        ? data.activitiesOtherText?.trim() || null
        : null,
      dismantlingRequired: activities.includes("SMONTAGGIO") || data.dismantlingRequired,
      electricalConnections: data.electricalConnections,
      wiringInterlocks: data.wiringInterlocks,
      testingRequired: activities.includes("COLLAUDO") || data.testingRequired,
      workAtHeight: data.workAtHeight,
      heightMeters: data.heightMeters ?? null,
      workArea: data.workArea ?? null,
      siteType: data.siteType ?? null,
      specialEnvironment: data.specialEnvironment,
      specialEnvironmentNote: data.specialEnvironmentNote ?? null,
      allowedHours: data.allowedHours ?? null,
      nightWork: data.nightWork,
      weekendWork: data.weekendWork,
      suggestedTechnicians: null,
      suggestedDurationDays: null,
      agreedDurationDays: data.agreedDurationDays ?? null,
      specialSkills: data.specialSkills ?? null,
      technicalNotes: data.technicalNotes ?? null,
    };
    const selectedProducts = parsePlannedProductForm(formData);
    const offeredProducts = parseOfferedProductCodes(formData);
    const versionText = String(formData.get("version") ?? "");
    if (!/^\d+$/.test(versionText)) throw new ConcurrencyError();
    const version = Number(versionText);

    await prisma.$transaction(async (tx) => {
      const current = await tx.projectTechnicalData.findUnique({
        where: { projectId: project.id },
        include: { productLines: { where: { deletedAt: null }, select: { category: true } } },
      });
      const catalogue = await tx.configOption.findMany({
        where: { category: "PRODUCT_TYPE", deletedAt: null },
        select: { code: true, isActive: true },
      });
      const managedCodes = new Set(catalogue.map((option) => option.code));
      const activeCodes = new Set(
        catalogue.filter((option) => option.isActive).map((option) => option.code),
      );
      const retainedCodes = new Set(
        (current?.productLines ?? [])
          .map((line) => line.category)
          .filter((code) => managedCodes.has(code)),
      );
      for (const product of selectedProducts) {
        if (!activeCodes.has(product.code) && !retainedCodes.has(product.code)) {
          throw new AppError(
            "One of the selected products is no longer available. Reload the page.",
          );
        }
      }

      const saved = await tx.project.updateMany({
        where: { id: project.id, version },
        data: { version: { increment: 1 } },
      });
      if (saved.count !== 1) throw new ConcurrencyError();

      const technical = await tx.projectTechnicalData.upsert({
        where: { projectId: project.id },
        create: { projectId: project.id, ...payload, createdById: user.id },
        update: payload,
      });
      await syncPlannedProductLines(tx, technical.id, selectedProducts, offeredProducts);

      // La durata concordata diventa la durata di riferimento della commessa.
      if (data.agreedDurationDays && data.agreedDurationDays > 0) {
        await tx.project.update({
          where: { id: project.id },
          data: { durationDays: data.agreedDurationDays },
        });
      }

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "MODIFICA_DATI_TECNICI",
        entity: "ProjectTechnicalData",
        entityId: project.id,
        entityLabel: project.code,
        summary: `Updated technical data for project ${project.code}`,
      });
    });

    refreshProject(project.id);
    return actionOk("Technical data saved.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function addProductLineAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("tecnici.modifica");
    const data = productLineSchema.parse(formToObject(formData));
    const project = await loadEditableProject(data.projectId, user.supplierId, user.role);

    const technical = await prisma.projectTechnicalData.upsert({
      where: { projectId: project.id },
      create: { projectId: project.id, createdById: user.id },
      update: {},
    });

    const count = await prisma.projectProductLine.count({
      where: { technicalDataId: technical.id, deletedAt: null },
    });
    const duplicate = await prisma.projectProductLine.findFirst({
      where: {
        technicalDataId: technical.id,
        category: data.category,
        deletedAt: null,
      },
    });
    if (duplicate) {
      throw new AppError("This product is already on the project.");
    }

    await prisma.projectProductLine.create({
      data: {
        technicalDataId: technical.id,
        category: data.category,
        description: data.description ?? null,
        quantity: data.quantity,
        width: data.width ?? null,
        height: data.height ?? null,
        unit: data.unit,
        complexity: data.complexity,
        estimatedDays: data.estimatedDays ?? null,
        sortOrder: count + 1,
      },
    });

    refreshProject(project.id);
    return actionOk("Product line added.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function removeProductLineAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("tecnici.modifica");
    const data = productLineDeleteSchema.parse(formToObject(formData));
    const project = await loadEditableProject(data.projectId, user.supplierId, user.role);

    // Soft delete: lo storico dei dati usati non viene mai perso.
    await prisma.projectProductLine.update({
      where: { id: data.lineId },
      data: { deletedAt: new Date(), status: "ARCHIVIATA" },
    });

    refreshProject(project.id);
    return actionOk("Product line archived.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function duplicateProjectAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  let newId: string | null = null;

  try {
    const user = await requireActionUser("commesse.duplica");
    const data = duplicateProjectSchema.parse(formToObject(formData));

    const source = await prisma.project.findFirst({
      where: { id: data.projectId, deletedAt: null },
      include: {
        technicalData: { include: { productLines: { where: { deletedAt: null } } } },
        lifts: { where: { deletedAt: null } },
      },
    });
    if (!source) throw new NotFoundError("The project to copy no longer exists.");

    const duplicate = await prisma.project.findUnique({ where: { code: data.code } });
    if (duplicate) {
      throw new AppError(`Code ${data.code} is already in use.`, {
        fieldErrors: { code: "Code already in use." },
      });
    }

    const created = await prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          code: data.code,
          title: source.title,
          customerName: source.customerName,
          siteAddress: source.siteAddress,
          zipCode: source.zipCode,
          city: source.city,
          province: source.province,
          region: source.region,
          macroArea: source.macroArea,
          latitude: source.latitude,
          longitude: source.longitude,
          mapsUrl: source.mapsUrl,
          contactName: source.contactName,
          contactPhone: source.contactPhone,
          contactEmail: source.contactEmail,
          plannerId: source.plannerId ?? user.id,
          supplierId: source.supplierId,
          priority: source.priority,
          hasContractConstraint: source.hasContractConstraint,
          description: source.description,
          externalLink: source.externalLink,
          status: "DA_COMPLETARE",
          durationDays: data.includePlanning ? source.durationDays : null,
          technicians: data.includePlanning ? source.technicians : null,
          createdById: user.id,
        },
      });

      await createReadinessChecklist(tx, project.id);

      const technical = await tx.projectTechnicalData.create({
        data: {
          projectId: project.id,
          totalProducts: source.technicalData?.totalProducts ?? null,
          mainProductType: source.technicalData?.mainProductType ?? null,
          quantitiesNote: source.technicalData?.quantitiesNote ?? null,
          dimensionsNote: source.technicalData?.dimensionsNote ?? null,
          handlingComplexity: source.technicalData?.handlingComplexity ?? null,
          installationType: source.technicalData?.installationType ?? null,
          dismantlingRequired: source.technicalData?.dismantlingRequired ?? false,
          electricalConnections: source.technicalData?.electricalConnections ?? false,
          wiringInterlocks: source.technicalData?.wiringInterlocks ?? false,
          testingRequired: source.technicalData?.testingRequired ?? false,
          workAtHeight: source.technicalData?.workAtHeight ?? false,
          heightMeters: source.technicalData?.heightMeters ?? null,
          workArea: source.technicalData?.workArea ?? null,
          siteType: source.technicalData?.siteType ?? null,
          specialEnvironment: source.technicalData?.specialEnvironment ?? false,
          allowedHours: source.technicalData?.allowedHours ?? null,
          nightWork: source.technicalData?.nightWork ?? false,
          weekendWork: source.technicalData?.weekendWork ?? false,
          suggestedTechnicians: source.technicalData?.suggestedTechnicians ?? null,
          suggestedDurationDays: source.technicalData?.suggestedDurationDays ?? null,
          agreedDurationDays: data.includePlanning
            ? (source.technicalData?.agreedDurationDays ?? null)
            : null,
          specialSkills: source.technicalData?.specialSkills ?? null,
          technicalNotes: source.technicalData?.technicalNotes ?? null,
          createdById: user.id,
        },
      });

      for (const line of source.technicalData?.productLines ?? []) {
        await tx.projectProductLine.create({
          data: {
            technicalDataId: technical.id,
            category: line.category,
            description: line.description,
            quantity: line.quantity,
            width: line.width,
            height: line.height,
            unit: line.unit,
            complexity: line.complexity,
            estimatedDays: line.estimatedDays,
            sortOrder: line.sortOrder,
          },
        });
      }

      for (const lift of source.lifts) {
        await tx.liftEquipment.create({
          data: {
            projectId: project.id,
            required: lift.required,
            type: lift.type,
            quantity: lift.quantity,
            capacity: lift.capacity,
            heightRequired: lift.heightRequired,
            responsibility: lift.responsibility,
            providerName: lift.providerName,
            status: "DA_DEFINIRE",
            isBlocking: lift.isBlocking,
            notes: lift.notes,
            createdById: user.id,
          },
        });
      }

      await recomputeProjectDerived(tx, project.id);
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "DUPLICAZIONE_COMMESSA",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: `Project ${project.code} created by copying ${source.code}`,
      });

      return project;
    });

    newId = created.id;
  } catch (error) {
    return toActionResult(error);
  }

  if (newId) {
    refreshProject(newId);
    redirect(`/commesse/${newId}`);
  }
  return actionOk("Project duplicated.");
}

/**
 * Soft-delete della commessa + collegamenti operativi (planning, readiness, ecc.).
 * Lo storico audit/revisioni resta; la commessa sparisce da liste e matrice.
 */
export async function deleteProjectAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  let deletedId: string | null = null;

  try {
    const user = await requireActionUser("commesse.archivia");
    const data = deleteProjectSchema.parse(formToObject(formData));
    const project = await loadEditableProject(
      data.projectId,
      user.supplierId,
      user.role,
    );
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id: project.id },
        data: {
          deletedAt: now,
          status: "ARCHIVIATA",
          archivedAt: now,
          version: { increment: 1 },
        },
      });

      await tx.planningAssignment.updateMany({
        where: { projectId: project.id, deletedAt: null },
        data: { deletedAt: now, status: "ANNULLATA", supersededAt: now },
      });
      await tx.planningProposal.updateMany({
        where: { projectId: project.id, deletedAt: null },
        data: { deletedAt: now },
      });
      await tx.preplanning.updateMany({
        where: { projectId: project.id, deletedAt: null },
        data: { deletedAt: now },
      });
      await tx.returnVisit.updateMany({
        where: { projectId: project.id, deletedAt: null },
        data: { deletedAt: now, status: "ANNULLATO" },
      });
      await tx.issue.updateMany({
        where: { projectId: project.id, deletedAt: null },
        data: { deletedAt: now, status: "ANNULLATO" },
      });
      await tx.comment.updateMany({
        where: { projectId: project.id, deletedAt: null },
        data: { deletedAt: now },
      });
      await tx.activityUpdate.updateMany({
        where: { projectId: project.id, deletedAt: null },
        data: { deletedAt: now },
      });
      await tx.liftEquipment.updateMany({
        where: { projectId: project.id, deletedAt: null },
        data: { deletedAt: now, status: "ANNULLATO" },
      });
      await tx.readinessItem.updateMany({
        where: { projectId: project.id, deletedAt: null },
        data: { deletedAt: now },
      });
      await tx.projectContact.updateMany({
        where: { projectId: project.id, deletedAt: null },
        data: { deletedAt: now },
      });
      await tx.projectTechnicalData.updateMany({
        where: { projectId: project.id, deletedAt: null },
        data: { deletedAt: now },
      });

      const technical = await tx.projectTechnicalData.findFirst({
        where: { projectId: project.id },
        select: { id: true },
      });
      if (technical) {
        await tx.projectProductLine.updateMany({
          where: { technicalDataId: technical.id, deletedAt: null },
          data: { deletedAt: now, status: "ARCHIVIATA" },
        });
      }

      await tx.notification.deleteMany({ where: { projectId: project.id } });

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "CANCELLAZIONE_COMMESSA",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: `Project ${project.code} deleted together with its operational links`,
      });
    });

    deletedId = project.id;
  } catch (error) {
    return toActionResult(error);
  }

  if (deletedId) {
    refreshProject(deletedId);
    redirect("/commesse");
  }
  return actionOk("Project deleted.");
}

export async function addCommentAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("commenti.scrivi");
    const data = commentSchema.parse(formToObject(formData));
    const project = await loadEditableProject(data.projectId, user.supplierId, user.role);

    let visibility = data.visibility ?? "CONDIVISO_FORNITORE";
    // Solo ruoli azienda con permesso possono creare commenti interni
    if (visibility === "INTERNO_AZIENDA") {
      const { can } = await import("@/lib/domain/permissions");
      if (!can(user.role, "commenti.interni")) {
        visibility = "CONDIVISO_FORNITORE";
      }
    }

    await prisma.comment.create({
      data: {
        projectId: project.id,
        body: data.body,
        visibility,
        createdById: user.id,
      },
    });

    refreshProject(project.id);
    return actionOk(
      visibility === "INTERNO_AZIENDA"
        ? "Internal comment saved (not visible to the supplier)."
        : "Comment added.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}
