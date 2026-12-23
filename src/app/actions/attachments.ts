"use server";

/**
 * Allegati: solo metadati + URL HTTPS verso repository IT.
 * Nessun upload binario, nessun blob SQLite, nessun file in public/.
 */
import { prisma } from "@/lib/db";
import { requireActionUser, denyInstallerOperationalWrite } from "@/lib/auth/guard";
import { isInstallerRole } from "@/lib/domain/enums";
import {
  installerCanSeeAttachment,
  validateAttachmentReference,
} from "@/lib/domain/attachments";
import {
  actionOk,
  AppError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { recordAudit } from "@/lib/services/audit";
import { loadProjectForUser, refreshProjectPages } from "@/lib/services/project-access";
import { settings } from "@/lib/services/settings";
import {
  attachmentIdSchema,
  attachmentReferenceSchema,
  formToObject,
} from "@/lib/validation/schemas";

export type AttachmentConfig = {
  enabled: boolean;
  provider: string;
  canAddReference: boolean;
  deferredSharePoint: boolean;
};

export async function getAttachmentConfig(): Promise<AttachmentConfig> {
  const enabled = await settings.attachmentsEnabled();
  const provider = (await settings.attachmentsProvider()).toUpperCase();
  const deferredSharePoint = provider === "SHAREPOINT_DEFERRED";
  const canAddReference =
    enabled && (provider === "EXTERNAL_LINK" || deferredSharePoint);
  return {
    enabled,
    provider,
    canAddReference,
    deferredSharePoint,
  };
}

export async function addAttachmentReferenceAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("commesse.modifica");
    denyInstallerOperationalWrite(user);
    const data = attachmentReferenceSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);
    const config = await getAttachmentConfig();
    if (!config.canAddReference) {
      throw new AppError(
        "Attachments are not enabled: the company repository is missing or the feature is switched off.",
      );
    }

    const check = validateAttachmentReference(data);
    if (!check.ok) throw new AppError(check.error);

    await prisma.$transaction(async (tx) => {
      const row = await tx.projectAttachment.create({
        data: {
          projectId: project.id,
          category: data.category,
          displayName: data.displayName.trim(),
          externalUrl: data.externalUrl.trim(),
          provider: "EXTERNAL_LINK",
          visibility: data.visibility,
          note: data.note?.trim() || null,
          createdById: user.id,
        },
      });
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "ALLEGATO_RIFERIMENTO_CREATO",
        entity: "ProjectAttachment",
        entityId: row.id,
        entityLabel: project.code,
        summary: `Riferimento allegato ${data.displayName.trim()} su ${project.code}`,
        details: {
          category: data.category,
          visibility: data.visibility,
          provider: "EXTERNAL_LINK",
        },
      });
    });

    refreshProjectPages(project.id);
    return actionOk("Attachment reference saved. The file stays in the IT repository.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function removeAttachmentReferenceAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("commesse.modifica");
    denyInstallerOperationalWrite(user);
    const data = attachmentIdSchema.parse(formToObject(formData));
    const row = await prisma.projectAttachment.findFirst({
      where: { id: data.attachmentId, deletedAt: null },
      include: { project: { select: { id: true, code: true, supplierId: true } } },
    });
    if (!row) throw new AppError("Attachment not found.");
    await loadProjectForUser(user, row.projectId);

    await prisma.$transaction(async (tx) => {
      await tx.projectAttachment.update({
        where: { id: row.id },
        data: { deletedAt: new Date() },
      });
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "ALLEGATO_RIFERIMENTO_RIMOSSO",
        entity: "ProjectAttachment",
        entityId: row.id,
        entityLabel: row.project.code,
        summary: `Rimosso riferimento ${row.displayName} da ${row.project.code}`,
      });
    });

    refreshProjectPages(row.projectId);
    return actionOk("Reference removed. The file in the IT repository was not deleted.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function listProjectAttachmentsAction(projectId: string) {
  try {
    const user = await requireActionUser("commesse.visualizza");
    const project = await loadProjectForUser(user, projectId);
    const config = await getAttachmentConfig();
    const rows = await prisma.projectAttachment.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { createdAt: "desc" },
      include: { createdBy: { select: { fullName: true } } },
    });
    const installer = isInstallerRole(user.role);
    const items = rows
      .filter((row) => !installer || installerCanSeeAttachment(row.visibility))
      .map((row) => ({
        id: row.id,
        category: row.category,
        displayName: row.displayName,
        externalUrl: installer ? row.externalUrl : row.externalUrl,
        visibility: row.visibility,
        provider: row.provider,
        note: row.note,
        createdAt: row.createdAt,
        createdByName: row.createdBy?.fullName ?? null,
      }));
    return { ok: true as const, items, config };
  } catch (error) {
    const result = toActionResult(error);
    return { ok: false as const, error: result.message };
  }
}
