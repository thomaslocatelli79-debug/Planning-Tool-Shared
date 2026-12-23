/**
 * Planned products on a project. Catalogue code is stored in
 * ProjectProductLine.category. Quantity is the planned quantity.
 * estimatedDays is never written here, so planning suggestions stay unchanged.
 */
import type { Prisma } from "@prisma/client";
import { AppError } from "@/lib/errors";

export type PlannedProductInput = {
  code: string;
  quantity: number;
};

export type ProductChoice = {
  code: string;
  label: string;
  inactive: boolean;
  quantity: number | null;
  sortOrder: number;
};

type CatalogueOption = {
  code: string;
  label: string;
  isActive: boolean;
  sortOrder: number;
};

type SelectedLine = {
  code: string;
  quantity: number;
};

export function parseOfferedProductCodes(formData: FormData): string[] {
  const codes = formData
    .getAll("offeredProduct")
    .map((value) => String(value).trim())
    .filter(Boolean);
  return [...new Set(codes)];
}

export function parsePlannedProductForm(formData: FormData): PlannedProductInput[] {
  const codes = formData.getAll("productCode").map((value) => String(value).trim()).filter(Boolean);
  if (new Set(codes).size !== codes.length) {
    throw new AppError("Each product can be selected only once.");
  }

  return codes.map((code) => {
    const raw = String(formData.get(`quantity_${code}`) ?? "").trim();
    if (!/^\d+$/.test(raw)) {
      throw new AppError("Enter a whole quantity of at least 1.", {
        fieldErrors: { [`quantity_${code}`]: "Enter a whole quantity from 1 to 10000." },
      });
    }
    const quantity = Number(raw);
    if (quantity < 1 || quantity > 10_000) {
      throw new AppError("Enter a whole quantity of at least 1.", {
        fieldErrors: { [`quantity_${code}`]: "Enter a whole quantity from 1 to 10000." },
      });
    }
    return { code, quantity };
  });
}

export function buildProductChoices(
  options: CatalogueOption[],
  selected: SelectedLine[],
): ProductChoice[] {
  const quantityByCode = new Map(selected.map((line) => [line.code, line.quantity]));
  const active = options
    .filter((option) => option.isActive)
    .map((option) => ({
      code: option.code,
      label: option.label,
      inactive: false,
      quantity: quantityByCode.get(option.code) ?? null,
      sortOrder: option.sortOrder,
    }));
  const known = new Set(active.map((option) => option.code));
  const historical: ProductChoice[] = [];
  for (const line of selected) {
    if (known.has(line.code)) continue;
    const stored = options.find((option) => option.code === line.code);
    // A category that is not a catalogue code is a legacy line. It is not offered
    // for selection, so saving Technical Data cannot archive or rewrite it.
    if (!stored) continue;
    historical.push({
      code: line.code,
      label: stored.label,
      inactive: true,
      quantity: line.quantity,
      sortOrder: stored.sortOrder,
    });
  }
  return [...active, ...historical].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label, "en"),
  );
}

export async function syncPlannedProductLines(
  tx: Prisma.TransactionClient,
  technicalDataId: string,
  selected: PlannedProductInput[],
  offeredCodes: readonly string[],
): Promise<void> {
  const catalogue = await tx.configOption.findMany({
    where: { category: "PRODUCT_TYPE", deletedAt: null },
    select: { code: true },
  });
  const managedCodes = new Set(catalogue.map((option) => option.code));
  const offered = new Set(offeredCodes.filter((code) => managedCodes.has(code)));
  const managedSelection = selected.filter((item) => managedCodes.has(item.code));
  const lines = await tx.projectProductLine.findMany({
    where: { technicalDataId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  const selectedCodes = new Set(managedSelection.map((item) => item.code));

  for (const [index, item] of managedSelection.entries()) {
    const matches = lines.filter((line) => line.category === item.code);
    const target = matches.find((line) => line.deletedAt == null) ?? matches[0];
    if (target) {
      await tx.projectProductLine.update({
        where: { id: target.id },
        data: {
          quantity: item.quantity,
          sortOrder: index + 1,
          deletedAt: null,
          status: "ATTIVA",
        },
      });
      for (const extra of matches) {
        if (extra.id === target.id || extra.deletedAt != null) continue;
        await tx.projectProductLine.update({
          where: { id: extra.id },
          data: { deletedAt: new Date(), status: "ARCHIVIATA" },
        });
      }
    } else {
      await tx.projectProductLine.create({
        data: {
          technicalDataId,
          category: item.code,
          quantity: item.quantity,
          estimatedDays: null,
          sortOrder: index + 1,
          status: "ATTIVA",
        },
      });
    }
  }

  for (const line of lines) {
    if (line.deletedAt != null || selectedCodes.has(line.category)) continue;
    if (!managedCodes.has(line.category) || !offered.has(line.category)) continue;
    await tx.projectProductLine.update({
      where: { id: line.id },
      data: { deletedAt: new Date(), status: "ARCHIVIATA" },
    });
  }
}
