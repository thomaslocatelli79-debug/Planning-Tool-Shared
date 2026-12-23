"use server";

/**
 * Personalizzazione Admin + import Excel fornitori.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireActionUser } from "@/lib/auth/guard";
import { prisma } from "@/lib/db";
import {
  actionOk,
  AppError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { getRequestIp } from "@/lib/request";
import { recordAudit } from "@/lib/services/audit";
import {
  applySupplierImport,
  parseSupplierWorkbook,
  type SupplierImportRow,
} from "@/lib/services/supplier-import";

function revalidatePersonalizzazione() {
  revalidatePath("/personalizzazione");
  revalidatePath("/planning");
  revalidatePath("/squadre");
  revalidatePath("/commesse");
}

const optionSchema = z.object({
  id: z.string().optional(),
  category: z.string().min(1),
  code: z.string().min(1).max(80),
  label: z.string().min(1).max(300),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(100),
  requiresText: z.string().optional(),
  isActive: z.string().optional(),
});

export async function saveConfigOptionAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("personalizzazione.gestisci");
    const data = optionSchema.parse(Object.fromEntries(formData.entries()));
    const requiresText = data.requiresText === "1" || data.requiresText === "on";
    const isActive = data.isActive !== "0";

    if (data.id) {
      await prisma.configOption.update({
        where: { id: data.id },
        data: {
          label: data.label,
          sortOrder: data.sortOrder,
          requiresText,
          isActive,
        },
      });
    } else {
      const code = data.code.toUpperCase().replace(/\s+/g, "_");
      const duplicate = await prisma.configOption.findUnique({
        where: { category_code: { category: data.category, code } },
      });
      if (duplicate) {
        throw new AppError("This code is already in the catalogue.");
      }
      if (data.category === "PRODUCT_TYPE") {
        const usedByProjectLine = await prisma.projectProductLine.findFirst({
          where: { category: code },
          select: { id: true },
        });
        if (usedByProjectLine) {
          throw new AppError(
            "This code is already used by an existing project line. Choose a different code.",
          );
        }
      }
      await prisma.configOption.create({
        data: {
          category: data.category,
          code,
          label: data.label,
          sortOrder: data.sortOrder,
          requiresText,
          isActive,
        },
      });
    }

    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: "CONFIG_OPTION_SALVATA",
      entity: "ConfigOption",
      entityLabel: data.code,
      summary: `${data.category}/${data.code}`,
      ip: await getRequestIp(),
    });

    revalidatePersonalizzazione();
    return actionOk("Option saved.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deactivateConfigOptionAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("personalizzazione.gestisci");
    const id = String(formData.get("id") ?? "");
    if (!id) throw new AppError("Option not found.");
    await prisma.configOption.update({
      where: { id },
      data: { isActive: false },
    });
    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: "CONFIG_OPTION_DISATTIVATA",
      entity: "ConfigOption",
      entityId: id,
      summary: "Opzione disattivata (non eliminata)",
      ip: await getRequestIp(),
    });
    revalidatePersonalizzazione();
    return actionOk("Option deactivated.");
  } catch (error) {
    return toActionResult(error);
  }
}

/** Preview import — salva JSON in session storage client-side; action returns preview. */
export async function previewSupplierImportAction(
  formData: FormData,
): Promise<
  | { ok: true; preview: Awaited<ReturnType<typeof parseSupplierWorkbook>>; rowsJson: string }
  | { ok: false; message: string }
> {
  try {
    await requireActionUser("fornitori.importa");
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return { ok: false, message: "Select an .xlsx file." };
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const preview = await parseSupplierWorkbook(buffer);
    return {
      ok: true,
      preview,
      rowsJson: JSON.stringify(preview.rows),
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Import failed.",
    };
  }
}

export async function applySupplierImportAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("fornitori.importa");
    const rowsJson = String(formData.get("rowsJson") ?? "");
    if (!rowsJson) throw new AppError("The preview expired: upload the file again.");
    let rows: SupplierImportRow[];
    try {
      rows = JSON.parse(rowsJson) as SupplierImportRow[];
    } catch {
      throw new AppError("The preview payload is not valid: upload the file again.");
    }
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new AppError("There is no valid row to import.");
    }
    for (const row of rows) {
      if (
        !row ||
        typeof row.supplierCode !== "string" ||
        typeof row.teamCode !== "string" ||
        typeof row.supplierName !== "string"
      ) {
        throw new AppError("The import row structure is not valid.");
      }
    }
    const result = await applySupplierImport(rows, user.id);
    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: "IMPORT_FORNITORI_EXCEL",
      entity: "Supplier",
      summary: `Importati ${result.suppliers} fornitori, ${result.teams} squadre`,
      ip: await getRequestIp(),
    });
    revalidatePersonalizzazione();
    return actionOk(
      `Update completed: ${result.suppliers} suppliers, ${result.teams} crews.`,
    );
  } catch (error) {
    return toActionResult(error);
  }
}
