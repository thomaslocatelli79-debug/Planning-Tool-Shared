export type InstallationKpiRecord = {
  projectId: string;
  supplierId: string;
  supplierName: string;
  productCode: string;
  productLabel: string;
  quantity: number;
  occurredAt: Date | string;
  deletedAt: Date | string | null;
};

export type InstallationKpiCompletedProject = {
  id: string;
  actualEnd: Date | string | null;
  plannedProductCount: number;
  hasActiveInstallationRecord: boolean;
};

export type InstallationKpiFilters = {
  from: Date;
  to: Date;
  supplierId?: string;
  productCode?: string;
};

export type InstallationKpiResult = {
  totalInstalledUnits: number;
  installedProductTypes: number;
  installationContractors: number;
  projectsWithRecordedInstallations: number;
  completedProjectsWithoutRecordedQuantities: number;
  byProduct: Array<{ code: string; label: string; quantity: number }>;
  byContractor: Array<{ id: string; name: string; quantity: number }>;
  matrix: {
    products: Array<{ code: string; label: string }>;
    rows: Array<{
      supplierId: string;
      supplierName: string;
      quantities: Record<string, number>;
      total: number;
    }>;
    columnTotals: Record<string, number>;
    grandTotal: number;
  };
};

function inPeriod(value: Date | string, from: Date, to: Date): boolean {
  const time = new Date(value).getTime();
  return time >= from.getTime() && time <= to.getTime();
}

export function activeInstallationRecords(
  records: InstallationKpiRecord[],
): InstallationKpiRecord[] {
  return records.filter((record) => record.deletedAt == null);
}

export function computeInstallationKpi(input: {
  records: InstallationKpiRecord[];
  completedProjects: InstallationKpiCompletedProject[];
  filters: InstallationKpiFilters;
}): InstallationKpiResult {
  const scoped = activeInstallationRecords(input.records).filter((record) => {
    if (!inPeriod(record.occurredAt, input.filters.from, input.filters.to)) return false;
    if (input.filters.supplierId && record.supplierId !== input.filters.supplierId) return false;
    if (input.filters.productCode && record.productCode !== input.filters.productCode) return false;
    return true;
  });

  const byProductMap = new Map<string, { label: string; quantity: number }>();
  const byContractorMap = new Map<string, { name: string; quantity: number }>();
  const matrixMap = new Map<string, { name: string; quantities: Record<string, number>; total: number }>();
  const projects = new Set<string>();
  const positiveProducts = new Set<string>();
  const positiveContractors = new Set<string>();
  let totalInstalledUnits = 0;

  for (const record of scoped) {
    totalInstalledUnits += record.quantity;
    projects.add(record.projectId);
    const product = byProductMap.get(record.productCode) ?? {
      label: record.productLabel,
      quantity: 0,
    };
    product.quantity += record.quantity;
    if (record.productLabel) product.label = record.productLabel;
    byProductMap.set(record.productCode, product);

    const contractor = byContractorMap.get(record.supplierId) ?? {
      name: record.supplierName,
      quantity: 0,
    };
    contractor.quantity += record.quantity;
    byContractorMap.set(record.supplierId, contractor);

    const row = matrixMap.get(record.supplierId) ?? {
      name: record.supplierName,
      quantities: {},
      total: 0,
    };
    row.quantities[record.productCode] = (row.quantities[record.productCode] ?? 0) + record.quantity;
    row.total += record.quantity;
    matrixMap.set(record.supplierId, row);

    if (record.quantity > 0) {
      positiveProducts.add(record.productCode);
      positiveContractors.add(record.supplierId);
    }
  }

  const byProduct = [...byProductMap.entries()]
    .map(([code, value]) => ({ code, label: value.label, quantity: value.quantity }))
    .sort((a, b) => b.quantity - a.quantity || a.label.localeCompare(b.label));
  const byContractor = [...byContractorMap.entries()]
    .map(([id, value]) => ({ id, name: value.name, quantity: value.quantity }))
    .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name));
  const products = byProduct.map((item) => ({ code: item.code, label: item.label }));
  const columnTotals: Record<string, number> = {};
  for (const product of products) {
    columnTotals[product.code] = byProductMap.get(product.code)?.quantity ?? 0;
  }

  const missing = input.completedProjects.filter((project) => {
    if (!project.actualEnd) return false;
    if (!inPeriod(project.actualEnd, input.filters.from, input.filters.to)) return false;
    if (project.plannedProductCount <= 0) return false;
    return !project.hasActiveInstallationRecord;
  }).length;

  return {
    totalInstalledUnits,
    installedProductTypes: positiveProducts.size,
    installationContractors: positiveContractors.size,
    projectsWithRecordedInstallations: projects.size,
    completedProjectsWithoutRecordedQuantities: missing,
    byProduct,
    byContractor,
    matrix: {
      products,
      rows: [...matrixMap.entries()]
        .map(([supplierId, row]) => ({
          supplierId,
          supplierName: row.name,
          quantities: row.quantities,
          total: row.total,
        }))
        .sort((a, b) => b.total - a.total || a.supplierName.localeCompare(b.supplierName)),
      columnTotals,
      grandTotal: totalInstalledUnits,
    },
  };
}
