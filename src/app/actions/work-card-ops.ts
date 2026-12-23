/**
 * Azioni H&S / logistica / note Installatore per Scheda Operativa v4.
 */
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireActionUser } from "@/lib/auth/guard";
import { prisma } from "@/lib/db";
import { isInstallerRole } from "@/lib/domain/enums";
import {
  actionOk,
  AppError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { getRequestIp } from "@/lib/request";
import { assertProjectVisibleToUser } from "@/lib/security/scope";
import { recordAudit } from "@/lib/services/audit";
import { notifyCompanySide } from "@/lib/services/notifications";

function revalidate(projectId: string) {
  revalidatePath("/planning");
  revalidatePath("/da-fare");
  revalidatePath(`/commesse/${projectId}`);
}

const hsSchema = z.object({
  projectId: z.string().min(1),
  hsSiteAccessStatus: z.enum(["OK", "NOT_OK", "DA_VERIFICARE", "NON_APPLICABILE", "APPROVATO"]),
  hsDocsStatus: z.enum(["OK", "NOT_OK", "DA_VERIFICARE", "NON_APPLICABILE"]),
  hsNote: z.string().max(500).optional().nullable(),
  markOk: z.string().optional(),
});

export async function saveHsSectionAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("hs.revisiona");
    const data = hsSchema.parse(Object.fromEntries(formData.entries()));
    const project = await prisma.project.findFirst({
      where: { id: data.projectId, deletedAt: null },
    });
    if (!project) throw new AppError("Project not found.");
    await assertProjectVisibleToUser(user, project);

    let site = data.hsSiteAccessStatus;
    let docs = data.hsDocsStatus;
    if (data.markOk === "1") {
      site = "OK";
      docs = "OK";
    }
    const passed =
      (site === "OK" || site === "NON_APPLICABILE" || site === "APPROVATO") &&
      (docs === "OK" || docs === "NON_APPLICABILE");

    await prisma.project.update({
      where: { id: project.id },
      data: {
        hsSiteAccessStatus: site === "APPROVATO" ? "OK" : site,
        hsDocsStatus: docs,
        hsNote: data.hsNote || null,
        hsConfirmedAt: passed ? new Date() : null,
        hsConfirmedById: passed ? user.id : null,
        simplifiedAccessHsStatus:
          site === "OK" || site === "APPROVATO"
            ? "APPROVATO"
            : site === "NON_APPLICABILE"
              ? "NON_APPLICABILE"
              : "DA_VERIFICARE",
        version: { increment: 1 },
      },
    });

    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: "HS_AGGIORNATO",
      entity: "Project",
      entityId: project.id,
      entityLabel: project.code,
      summary: passed ? "H&S OK" : `H&S aggiornato (${site}/${docs})`,
      ip: await getRequestIp(),
    });

    revalidate(project.id);
    return actionOk(passed ? "H&S OK registrato." : "H&S aggiornato.");
  } catch (error) {
    return toActionResult(error);
  }
}

const logisticsSchema = z.object({
  projectId: z.string().min(1),
  deliveryStatus: z.string().min(1),
  unloadingStatus: z.string().min(1),
});

export async function saveLogisticsAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("pianificazione.modifica");
    if (isInstallerRole(user.role)) {
      throw new AppError("Solo l'Azienda aggiorna la logistica ufficiale.");
    }
    const data = logisticsSchema.parse(Object.fromEntries(formData.entries()));
    const project = await prisma.project.findFirst({
      where: { id: data.projectId, deletedAt: null },
    });
    if (!project) throw new AppError("Project not found.");
    await assertProjectVisibleToUser(user, project);

    await prisma.project.update({
      where: { id: project.id },
      data: {
        deliveryStatus: data.deliveryStatus,
        unloadingStatus: data.unloadingStatus,
        unloadingResponsibility:
          data.unloadingStatus === "CLIENTE"
            ? "CLIENTE"
            : data.unloadingStatus === "AZIENDA"
              ? "AZIENDA"
              : data.unloadingStatus === "INSTALLATORE"
                ? "INSTALLATORE"
                : data.unloadingStatus === "NON_APPLICABILE"
                  ? "NON_RICHIESTI"
                  : "DA_DEFINIRE",
        version: { increment: 1 },
      },
    });
    revalidate(project.id);
    return actionOk("Logistica aggiornata.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function saveInstallerNoteAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("commenti.scrivi");
    const projectId = String(formData.get("projectId") ?? "");
    const note = String(formData.get("note") ?? "").slice(0, 500);
    const project = await prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
    });
    if (!project) throw new AppError("Project not found.");
    await assertProjectVisibleToUser(user, project);

    await prisma.project.update({
      where: { id: project.id },
      data: {
        installerNote: note || null,
        installerNoteAt: new Date(),
        installerNoteById: user.id,
      },
    });

    if (isInstallerRole(user.role) && note) {
      await notifyCompanySide(prisma, {
        plannerId: project.plannerId,
        excludeUserId: user.id,
        payload: {
          type: "AZIONE_RICHIESTA",
          title: `Nota Installatore — ${project.code}`,
          body: note.slice(0, 180),
          projectId: project.id,
          link: `/planning?progetto=${project.id}`,
        },
      });
    }

    revalidate(project.id);
    return actionOk("Note saved.");
  } catch (error) {
    return toActionResult(error);
  }
}
