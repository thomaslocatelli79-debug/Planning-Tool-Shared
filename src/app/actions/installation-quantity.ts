"use server";

import { requireActionUser, denyInstallerOperationalWrite } from "@/lib/auth/guard";
import { prisma } from "@/lib/db";
import {
  actionOk,
  AppError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { loadProjectForUser, refreshProjectPages } from "@/lib/services/project-access";
import {
  correctInstallationQuantity,
  loadInstallationFormContext,
  parseInstalledQuantityForm,
  recordInstallationQuantitiesInTx,
  reverseInstallationQuantity,
} from "@/lib/services/installation-quantity";
import { installationDiscrepancies, returnVisitOverages } from "@/lib/domain/installation-discrepancy";
import { parseDateInput } from "@/lib/utils/dates";

export async function recordReturnVisitQuantitiesAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("ritorni.gestisci");
    denyInstallerOperationalWrite(user);
    const projectId = String(formData.get("projectId") ?? "").trim();
    const returnVisitId = String(formData.get("returnVisitId") ?? "").trim();
    const expectedVersion = Number(formData.get("expectedVersion"));
    if (!projectId || !returnVisitId) throw new AppError("The return visit is missing.");
    const project = await loadProjectForUser(user, projectId);
    const installed = parseInstalledQuantityForm(formData);
    if (installed.lines.length === 0) {
      throw new AppError("Enter at least one installed quantity.");
    }
    if (!installed.confirmedPerformed) {
      throw new AppError("Confirm that these quantities are work already carried out.");
    }
    const formContext = await loadInstallationFormContext(project.id);
    const previouslyInstalled = Object.fromEntries(
      formContext.products.map((product) => [product.code, product.previouslyInstalled ?? null]),
    );
    const overages = returnVisitOverages(
      formContext.products.map((product) => ({
        code: product.code,
        label: product.label,
        quantity: product.plannedQuantity,
      })),
      previouslyInstalled,
      installed.lines,
    );
    if (overages.length > 0 && String(formData.get("overQuantityConfirmed") ?? "") !== "1") {
      throw new AppError(
        "The additional quantities exceed the planned quantities. Confirm the excess to record them.",
      );
    }
    if (!Number.isInteger(expectedVersion)) {
      throw new AppError("The project version is missing.");
    }

    await prisma.$transaction(async (tx) => {
      const updated = await tx.project.updateMany({
        where: { id: project.id, version: expectedVersion },
        data: { version: { increment: 1 } },
      });
      if (updated.count !== 1) {
        throw new AppError("The project was updated by someone else. Reload and try again.");
      }
      await recordInstallationQuantitiesInTx(
        tx,
        {
          projectId: project.id,
          source: "RETURN_VISIT",
          returnVisitId,
          submissionKey: installed.submissionKey,
          occurredAt: installed.occurredAt ?? new Date(),
          lines: installed.lines,
          confirmedPerformed: true,
        },
        { id: user.id, fullName: user.fullName, role: user.role },
      );
    });

    refreshProjectPages(project.id);
    return actionOk("Installed quantities recorded.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function correctInstallationQuantityAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser();
    denyInstallerOperationalWrite(user);
    const id = String(formData.get("id") ?? "").trim();
    const raw = String(formData.get("quantity") ?? "").trim();
    if (!/^\d+$/.test(raw)) {
      throw new AppError("Installed quantity must be a whole number from 0 to 10000.");
    }
    const current = await prisma.installationQuantity.findUnique({ where: { id } });
    if (!current) throw new AppError("Installation quantity not found.");
    await loadProjectForUser(user, current.projectId);
    await correctInstallationQuantity(
      {
        id,
        quantity: Number(raw),
        submissionKey: String(formData.get("submissionKey") ?? "").trim(),
        occurredAt: parseDateInput(formData.get("occurredAt")) ?? undefined,
        note: String(formData.get("note") ?? "").trim() || null,
      },
      { id: user.id, fullName: user.fullName, role: user.role },
    );
    refreshProjectPages(current.projectId);
    return actionOk("Installed quantity corrected.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function reverseInstallationQuantityAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser();
    denyInstallerOperationalWrite(user);
    const id = String(formData.get("id") ?? "").trim();
    const current = await prisma.installationQuantity.findUnique({ where: { id } });
    if (!current) throw new AppError("Installation quantity not found.");
    await loadProjectForUser(user, current.projectId);
    await reverseInstallationQuantity(
      { id, note: String(formData.get("note") ?? "").trim() || null },
      { id: user.id, fullName: user.fullName, role: user.role },
    );
    refreshProjectPages(current.projectId);
    return actionOk("Recording cancelled.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function recordOmittedInstallationQuantitiesAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("avanzamento.aggiorna");
    denyInstallerOperationalWrite(user);
    const projectId = String(formData.get("projectId") ?? "").trim();
    if (!projectId) throw new AppError("The project is missing.");
    const project = await loadProjectForUser(user, projectId);
    if (!project.finalOutcome) {
      throw new AppError("Installed quantities can be recorded here only after the activity is closed.");
    }
    const installed = parseInstalledQuantityForm(formData);
    if (installed.lines.length === 0) {
      throw new AppError("Enter at least one installed quantity.");
    }
    if (!installed.confirmedPerformed) {
      throw new AppError("Confirm that these quantities are work already carried out.");
    }
    if (project.finalOutcome === "NON_ESEGUITA" && installed.positivePosted) {
      throw new AppError("A not-performed outcome cannot record a positive installed quantity.");
    }
    const formContext = await loadInstallationFormContext(project.id);
    const discrepancies = installationDiscrepancies(
      formContext.products.map((product) => ({
        code: product.code,
        label: product.label,
        quantity: product.plannedQuantity,
      })),
      installed.lines,
    );
    if (discrepancies.length > 0 && String(formData.get("quantityDiscrepancyConfirmed") ?? "") !== "1") {
      throw new AppError(
        "The recorded quantities differ from the planned quantities. Confirm the mismatch to record them.",
      );
    }

    const statusBefore = project.status;
    const planningBefore = project.planningStatus;
    const outcomeBefore = project.finalOutcome;
    await prisma.$transaction(async (tx) => {
      const alreadyRecorded = await tx.installationQuantity.findMany({
        where: { projectId: project.id, deletedAt: null },
        select: { productCode: true },
      });
      const recordedCodes = new Set(alreadyRecorded.map((row) => row.productCode));
      const linesToRecord = installed.lines.filter((line) => !recordedCodes.has(line.productCode));
      if (linesToRecord.length === 0) {
        throw new AppError("Those products already have an active installed quantity.");
      }
      await recordInstallationQuantitiesInTx(
        tx,
        {
          projectId: project.id,
          source: "COMPLETION",
          submissionKey: installed.submissionKey,
          occurredAt: installed.occurredAt ?? new Date(),
          lines: linesToRecord,
          confirmedPerformed: true,
        },
        { id: user.id, fullName: user.fullName, role: user.role },
      );
      const after = await tx.project.findUniqueOrThrow({
        where: { id: project.id },
        select: { status: true, planningStatus: true, finalOutcome: true },
      });
      if (
        after.status !== statusBefore ||
        after.planningStatus !== planningBefore ||
        after.finalOutcome !== outcomeBefore
      ) {
        throw new AppError("Recording quantities must not change the project status.");
      }
    });

    refreshProjectPages(project.id);
    return actionOk("Installed quantities recorded.");
  } catch (error) {
    return toActionResult(error);
  }
}
