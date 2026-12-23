import { prisma } from "@/lib/db";
import {
  computeInstallationKpi,
  type InstallationKpiFilters,
  type InstallationKpiResult,
} from "@/lib/domain/installation-kpi";
import { dayEnd, toDay } from "@/lib/utils/dates";

export type InstallationKpiQuery = InstallationKpiFilters & {
  /** Existing KPI crew filter. Installation quantities have no crew attribution. */
  teamId?: string;
  macroArea?: string;
  plannerId?: string;
};

export type InstallationKpiPageData = {
  result: InstallationKpiResult;
  contractors: Array<{ id: string; name: string }>;
  products: Array<{ code: string; label: string }>;
  crewFilterIgnored: boolean;
};

export async function loadInstallationKpi(
  query: InstallationKpiQuery,
): Promise<InstallationKpiPageData> {
  const from = toDay(query.from);
  const to = dayEnd(query.to);
  const supplierId = query.supplierId || undefined;
  const productCode = query.productCode || undefined;

  const recordWhere = {
    deletedAt: null,
    occurredAt: { gte: from, lte: to },
    ...(supplierId ? { supplierId } : {}),
    ...(productCode ? { productCode } : {}),
    project: {
      deletedAt: null,
      ...(query.macroArea ? { macroArea: query.macroArea } : {}),
      ...(query.plannerId ? { plannerId: query.plannerId } : {}),
    },
  };

  const [records, completedProjects, contractors, catalogue] = await Promise.all([
    prisma.installationQuantity.findMany({
      where: recordWhere,
      select: {
        projectId: true,
        supplierId: true,
        productCode: true,
        productLabel: true,
        quantity: true,
        occurredAt: true,
        deletedAt: true,
        supplier: { select: { name: true } },
      },
    }),
    prisma.project.findMany({
      where: {
        deletedAt: null,
        status: { in: ["COMPLETATA", "ARCHIVIATA"] },
        actualEnd: { gte: from, lte: to },
        ...(query.macroArea ? { macroArea: query.macroArea } : {}),
        ...(query.plannerId ? { plannerId: query.plannerId } : {}),
        ...(supplierId
          ? {
              OR: [
                { supplierId },
                { installationQuantities: { some: { supplierId, deletedAt: null } } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        actualEnd: true,
        technicalData: {
          select: {
            productLines: {
              where: { deletedAt: null },
              select: { id: true },
            },
          },
        },
        installationQuantities: {
          where: { deletedAt: null },
          select: { id: true },
          take: 1,
        },
      },
    }),
    prisma.supplier.findMany({
      where: {
        deletedAt: null,
        ...(supplierId ? { id: supplierId } : {}),
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.configOption.findMany({
      where: { category: "PRODUCT_TYPE", deletedAt: null },
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
      select: { code: true, label: true },
    }),
  ]);

  const historicalProducts = await prisma.installationQuantity.findMany({
    where: {
      deletedAt: null,
      ...(supplierId ? { supplierId } : {}),
    },
    distinct: ["productCode"],
    select: { productCode: true, productLabel: true },
  });

  const productMap = new Map<string, string>();
  for (const option of catalogue) productMap.set(option.code, option.label);
  for (const row of historicalProducts) {
    if (!productMap.has(row.productCode)) productMap.set(row.productCode, row.productLabel);
  }

  return {
    result: computeInstallationKpi({
      records: records.map((record) => ({
        projectId: record.projectId,
        supplierId: record.supplierId,
        supplierName: record.supplier.name,
        productCode: record.productCode,
        productLabel: record.productLabel,
        quantity: record.quantity,
        occurredAt: record.occurredAt,
        deletedAt: record.deletedAt,
      })),
      completedProjects: completedProjects.map((project) => ({
        id: project.id,
        actualEnd: project.actualEnd,
        plannedProductCount: project.technicalData?.productLines.length ?? 0,
        hasActiveInstallationRecord: project.installationQuantities.length > 0,
      })),
      filters: { from, to, supplierId, productCode },
    }),
    contractors,
    products: [...productMap.entries()].map(([code, label]) => ({ code, label })),
    crewFilterIgnored: Boolean(query.teamId),
  };
}
