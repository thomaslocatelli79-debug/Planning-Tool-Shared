"use server";

/**
 * Server action della readiness operativa, del contatto cliente e dei mezzi
 * di sollevamento.
 */
import { prisma } from "@/lib/db";
import { requireActionUser, denyInstallerOperationalWrite } from "@/lib/auth/guard";
import {
  canSetReadinessState,
  isRestrictedReadinessCode,
  READINESS_CODE_DATE_AGREED,
} from "@/lib/domain/readiness";
import { asReadinessState } from "@/lib/domain/coerce";
import {
  LIFT_STATUS_LABELS,
  LIFT_TYPE_LABELS,
  READINESS_STATE_LABELS,
  RESPONSIBILITY_LABELS,
} from "@/lib/domain/labels";
import {
  actionOk,
  AppError,
  NotFoundError,
  PermissionError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { recordAudit } from "@/lib/services/audit";
import { notifyCompanySide } from "@/lib/services/notifications";
import { loadProjectForUser, refreshProjectPages } from "@/lib/services/project-access";
import { recomputeProjectDerived } from "@/lib/services/project-context";
import {
  customerContactSchema,
  formToObject,
  liftSchema,
  readinessQuickSchema,
  readinessUpdateSchema,
} from "@/lib/validation/schemas";

export async function updateReadinessItemAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("readiness.aggiorna");
    denyInstallerOperationalWrite(user);
    const data = readinessUpdateSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);

    const item = await prisma.readinessItem.findFirst({
      where: { id: data.itemId, projectId: project.id, deletedAt: null },
    });
    if (!item) throw new NotFoundError("The readiness item no longer exists.");

    if (!canSetReadinessState(user.role, item.code, data.state)) {
      throw new PermissionError(
        "Only the company (Planner, Operations Manager or Administrator) can update this item.",
      );
    }

    const previous = asReadinessState(item.state);

    await prisma.$transaction(async (tx) => {
      await tx.readinessItem.update({
        where: { id: item.id },
        data: {
          state: data.state,
          responsibility: data.responsibility ?? item.responsibility,
          ownerName: data.ownerName ?? null,
          dueDate: data.dueDate ?? null,
          note: data.note ?? null,
          confirmedAt: data.state === "VERDE" ? new Date() : null,
          status: data.state === "VERDE" ? "CHIUSA" : "APERTA",
          updatedById: user.id,
        },
      });

      // La data concordata con il cliente aggiorna anche la commessa.
      if (item.code === READINESS_CODE_DATE_AGREED && data.state === "VERDE") {
        await tx.project.update({
          where: { id: project.id },
          data: { agreedDate: data.dueDate ?? project.agreedDate ?? new Date() },
        });
      }

      const summary = await recomputeProjectDerived(tx, project.id);

      if (data.state === "ROSSO" && item.isBlocking) {
        await notifyCompanySide(tx, {
          plannerId: project.plannerId,
          excludeUserId: user.id,
          payload: {
            type: "BLOCCO_READINESS",
            title: `Blocco readiness su ${project.code}`,
            body: `${item.label}: segnalato come bloccante da ${user.fullName}.`,
            severity: "BLOCCO",
            projectId: project.id,
            link: `/commesse/${project.id}?sezione=readiness`,
          },
        });
      }

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "AGGIORNAMENTO_READINESS",
        entity: "ReadinessItem",
        entityId: item.id,
        entityLabel: `${project.code} - ${item.label}`,
        summary: `${item.label}: da "${READINESS_STATE_LABELS[previous]}" a "${READINESS_STATE_LABELS[data.state]}" (readiness ${summary.percent}%)`,
        details: { responsabile: data.responsibility ?? item.responsibility },
      });
    });

    refreshProjectPages(project.id);
    return actionOk(`${item.label}: ${READINESS_STATE_LABELS[data.state]}.`);
  } catch (error) {
    return toActionResult(error);
  }
}

/** Pulsanti rapidi: Conferma pronto / Da verificare / Segnala blocco / Non applicabile. */
export async function quickReadinessAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("readiness.aggiorna");
    denyInstallerOperationalWrite(user);
    const data = readinessQuickSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);

    const item = await prisma.readinessItem.findFirst({
      where: { id: data.itemId, projectId: project.id, deletedAt: null },
    });
    if (!item) throw new NotFoundError("The readiness item no longer exists.");

    if (!canSetReadinessState(user.role, item.code, data.state)) {
      throw new PermissionError(
        isRestrictedReadinessCode(item.code)
          ? "This item is the company's responsibility: the Installer cannot change it."
          : "You do not have permission to change this item.",
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.readinessItem.update({
        where: { id: item.id },
        data: {
          state: data.state,
          confirmedAt: data.state === "VERDE" ? new Date() : null,
          status: data.state === "VERDE" ? "CHIUSA" : "APERTA",
          updatedById: user.id,
        },
      });
      const summary = await recomputeProjectDerived(tx, project.id);
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "AGGIORNAMENTO_READINESS_RAPIDO",
        entity: "ReadinessItem",
        entityId: item.id,
        entityLabel: `${project.code} - ${item.label}`,
        summary: `${item.label}: ${READINESS_STATE_LABELS[data.state]} (readiness ${summary.percent}%)`,
      });
    });

    refreshProjectPages(project.id);
    return actionOk(`${item.label}: ${READINESS_STATE_LABELS[data.state]}.`);
  } catch (error) {
    return toActionResult(error);
  }
}

/**
 * Registra l'esito del contatto con il cliente finale.
 * L'Installatore non puo' eseguire questa azione.
 */
export async function registerCustomerContactAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("contatto_cliente.registra");
    const data = customerContactSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);

    if (data.outcome === "DATA_CONCORDATA" && !data.agreedDate) {
      throw new AppError("Enter the date agreed with the customer.", {
        fieldErrors: { agreedDate: "Date is required." },
      });
    }

    await prisma.$transaction(async (tx) => {
      const contactState = data.outcome === "NON_RAGGIUNGIBILE" ? "GIALLO" : "VERDE";

      await tx.readinessItem.updateMany({
        where: { projectId: project.id, code: "CLIENTE_CONTATTATO" },
        data: {
          state: contactState,
          note: data.note ?? null,
          confirmedAt: contactState === "VERDE" ? new Date() : null,
          status: contactState === "VERDE" ? "CHIUSA" : "APERTA",
          updatedById: user.id,
        },
      });

      if (data.outcome === "DATA_CONCORDATA") {
        await tx.readinessItem.updateMany({
          where: { projectId: project.id, code: READINESS_CODE_DATE_AGREED },
          data: {
            state: "VERDE",
            dueDate: data.agreedDate ?? null,
            confirmedAt: new Date(),
            status: "CHIUSA",
            updatedById: user.id,
          },
        });
      }

      await tx.project.update({
        where: { id: project.id },
        data: {
          customerContactedById: user.id,
          customerContactedAt: new Date(),
          agreedDate: data.agreedDate ?? project.agreedDate,
        },
      });

      await recomputeProjectDerived(tx, project.id);

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "CONTATTO_CLIENTE",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary:
          data.outcome === "DATA_CONCORDATA"
            ? "Customer contacted and date agreed"
            : data.outcome === "CONTATTATO"
              ? "Customer contacted"
              : "Customer not reachable",
        details: { nota: data.note ?? null },
      });
    });

    refreshProjectPages(project.id);
    return actionOk("Contact outcome recorded.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function saveLiftAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("mezzi.gestisci");
    const data = liftSchema.parse(formToObject(formData));
    const project = await loadProjectForUser(user, data.projectId);

    const payload = {
      required: data.required,
      type: data.type,
      quantity: data.quantity,
      capacity: data.capacity ?? null,
      heightRequired: data.heightRequired ?? null,
      responsibility: data.responsibility,
      providerName: data.providerName ?? null,
      scheduledAt: data.scheduledAt ?? null,
      status: data.status,
      confirmationNumber: data.confirmationNumber ?? null,
      contactName: data.contactName ?? null,
      contactPhone: data.contactPhone ?? null,
      notes: data.notes ?? null,
      isBlocking: data.isBlocking,
    };

    await prisma.$transaction(async (tx) => {
      if (data.liftId) {
        const existing = await tx.liftEquipment.findFirst({
          where: { id: data.liftId, projectId: project.id, deletedAt: null },
        });
        if (!existing) throw new NotFoundError("The lifting equipment no longer exists.");
        await tx.liftEquipment.update({ where: { id: existing.id }, data: payload });
      } else {
        await tx.liftEquipment.create({
          data: { ...payload, projectId: project.id, createdById: user.id },
        });
      }

      // La voce di readiness sui mezzi segue lo stato reale dei mezzi.
      const lifts = await tx.liftEquipment.findMany({
        where: { projectId: project.id, deletedAt: null },
      });
      const mandatory = lifts.filter((lift) => lift.required && lift.isBlocking);
      const allConfirmed =
        mandatory.length === 0 ||
        mandatory.every(
          (lift) => lift.status === "CONFERMATO" || lift.status === "PRESENTE_IN_SITO",
        );
      const anyUnavailable = mandatory.some((lift) => lift.status === "NON_DISPONIBILE");

      await tx.readinessItem.updateMany({
        where: { projectId: project.id, code: "MEZZI_CONFERMATI" },
        data: {
          state:
            mandatory.length === 0
              ? "GRIGIO"
              : anyUnavailable
                ? "ROSSO"
                : allConfirmed
                  ? "VERDE"
                  : "GIALLO",
          confirmedAt: allConfirmed && mandatory.length > 0 ? new Date() : null,
          updatedById: user.id,
        },
      });

      await recomputeProjectDerived(tx, project.id);

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: data.liftId ? "MODIFICA_MEZZO" : "AGGIUNTA_MEZZO",
        entity: "LiftEquipment",
        entityId: data.liftId ?? project.id,
        entityLabel: project.code,
        summary: `${LIFT_TYPE_LABELS[data.type]}: ${LIFT_STATUS_LABELS[data.status]} - a carico di ${RESPONSIBILITY_LABELS[data.responsibility]}`,
      });
    });

    refreshProjectPages(project.id);
    return actionOk("Lifting equipment saved.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function removeLiftAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("mezzi.gestisci");
    const projectId = String(formData.get("projectId") ?? "");
    const liftId = String(formData.get("liftId") ?? "");
    const project = await loadProjectForUser(user, projectId);

    await prisma.$transaction(async (tx) => {
      await tx.liftEquipment.updateMany({
        where: { id: liftId, projectId: project.id },
        data: { deletedAt: new Date(), status: "ANNULLATO" },
      });
      await recomputeProjectDerived(tx, project.id);
      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "RIMOZIONE_MEZZO",
        entity: "LiftEquipment",
        entityId: liftId,
        entityLabel: project.code,
        summary: "Mezzo di sollevamento archiviato",
      });
    });

    refreshProjectPages(project.id);
    return actionOk("Equipment archived.");
  } catch (error) {
    return toActionResult(error);
  }
}
