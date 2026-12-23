export type PlannedQuantity = {
  code: string;
  label: string;
  quantity: number | null;
};

export type RecordedQuantity = {
  productCode: string;
  quantity: number;
};

export type QuantityDiscrepancy = {
  code: string;
  label: string;
  planned: number | null;
  installed: number;
  remaining: number | null;
  excess: number;
};

export function installationDiscrepancies(
  planned: PlannedQuantity[],
  recorded: RecordedQuantity[],
): QuantityDiscrepancy[] {
  const plannedByCode = new Map(planned.map((row) => [row.code, row]));
  const recordedByCode = new Map<string, number>();
  for (const row of recorded) {
    recordedByCode.set(row.productCode, (recordedByCode.get(row.productCode) ?? 0) + row.quantity);
  }

  const discrepancies: QuantityDiscrepancy[] = [];
  for (const [code, installed] of recordedByCode) {
    const plan = plannedByCode.get(code);
    const plannedQuantity = plan?.quantity ?? null;
    if (plannedQuantity == null) {
      if (installed > 0) {
        discrepancies.push({
          code,
          label: plan?.label || code,
          planned: null,
          installed,
          remaining: null,
          excess: installed,
        });
      }
      continue;
    }
    if (installed === plannedQuantity) continue;
    discrepancies.push({
      code,
      label: plan?.label || code,
      planned: plannedQuantity,
      installed,
      remaining: Math.max(plannedQuantity - installed, 0),
      excess: Math.max(installed - plannedQuantity, 0),
    });
  }
  return discrepancies;
}

export function returnVisitOverages(
  planned: PlannedQuantity[],
  previouslyInstalled: Record<string, number | null>,
  additional: RecordedQuantity[],
): QuantityDiscrepancy[] {
  const combined: RecordedQuantity[] = [];
  for (const row of additional) {
    const previous = previouslyInstalled[row.productCode];
    if (previous == null) continue;
    combined.push({
      productCode: row.productCode,
      quantity: previous + row.quantity,
    });
  }
  return installationDiscrepancies(planned, combined).filter((row) => row.excess > 0);
}
