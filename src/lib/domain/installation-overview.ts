export type InstallationOverviewPlan = {
  code: string;
  label: string;
  quantity: number | null;
};

export type InstallationOverviewRecord = {
  productCode: string;
  productLabel: string;
  quantity: number;
  supplierName: string;
  deletedAt: Date | string | null;
};

export type InstallationOverviewRow = {
  code: string;
  label: string;
  planned: number | null;
  installed: number | null;
  remaining: number | null;
  excess: number;
  progressPercent: number | null;
  contractors: string[];
};

export type InstallationOverview = {
  plannedUnits: number;
  recordedUnits: number | null;
  remainingUnits: number | null;
  excessUnits: number;
  hasAnyRecord: boolean;
  completedWithoutRecords: boolean;
  progressPercent: number | null;
  overInstalled: boolean;
  rows: InstallationOverviewRow[];
};

function activeRecords(records: InstallationOverviewRecord[]): InstallationOverviewRecord[] {
  return records.filter((record) => record.deletedAt == null);
}

export function remainingQuantity(planned: number | null, installed: number | null): number | null {
  if (planned == null || installed == null) return null;
  return Math.max(planned - installed, 0);
}

export function excessQuantity(planned: number | null, installed: number | null): number {
  if (planned == null || installed == null) return 0;
  return Math.max(installed - planned, 0);
}

export function installationProgressPercent(
  planned: number | null,
  installed: number | null,
): number | null {
  if (planned == null || planned <= 0 || installed == null) return null;
  return Math.round((installed / planned) * 100);
}

export function buildInstallationOverview(input: {
  planned: InstallationOverviewPlan[];
  records: InstallationOverviewRecord[];
  completed: boolean;
}): InstallationOverview {
  const active = activeRecords(input.records);
  const installedByCode = new Map<string, { quantity: number; label: string; contractors: Set<string> }>();
  for (const record of active) {
    const current = installedByCode.get(record.productCode) ?? {
      quantity: 0,
      label: record.productLabel,
      contractors: new Set<string>(),
    };
    current.quantity += record.quantity;
    if (record.productLabel) current.label = record.productLabel;
    if (record.supplierName) current.contractors.add(record.supplierName);
    installedByCode.set(record.productCode, current);
  }

  const rows: InstallationOverviewRow[] = [];
  const seen = new Set<string>();
  for (const plan of input.planned) {
    if (!plan.code || seen.has(plan.code)) continue;
    seen.add(plan.code);
    const recorded = installedByCode.get(plan.code);
    const installed = recorded ? recorded.quantity : null;
    rows.push({
      code: plan.code,
      label: plan.label || recorded?.label || plan.code,
      planned: plan.quantity,
      installed,
      remaining: remainingQuantity(plan.quantity, installed),
      excess: excessQuantity(plan.quantity, installed),
      progressPercent: installationProgressPercent(plan.quantity, installed),
      contractors: recorded ? [...recorded.contractors] : [],
    });
  }
  for (const [code, recorded] of installedByCode) {
    if (seen.has(code)) continue;
    rows.push({
      code,
      label: recorded.label || code,
      planned: null,
      installed: recorded.quantity,
      remaining: null,
      excess: 0,
      progressPercent: null,
      contractors: [...recorded.contractors],
    });
  }

  const plannedUnits = input.planned.reduce((sum, plan) => sum + (plan.quantity ?? 0), 0);
  const hasAnyRecord = active.length > 0;
  const recordedUnits = hasAnyRecord
    ? active.reduce((sum, record) => sum + record.quantity, 0)
    : null;
  const remainingUnits = hasAnyRecord
    ? rows.reduce((sum, row) => sum + (row.remaining ?? 0), 0)
    : null;
  const excessUnits = rows.reduce((sum, row) => sum + row.excess, 0);
  const overInstalled = excessUnits > 0 || (recordedUnits != null && plannedUnits > 0 && recordedUnits > plannedUnits);
  const progressPercent = installationProgressPercent(plannedUnits > 0 ? plannedUnits : null, recordedUnits);

  return {
    plannedUnits,
    recordedUnits,
    remainingUnits,
    excessUnits,
    hasAnyRecord,
    completedWithoutRecords: input.completed && plannedUnits > 0 && !hasAnyRecord,
    progressPercent,
    overInstalled,
    rows,
  };
}
