/**
 * Filtro Planning: sola visualizzazione.
 * L'occupancy si valuta sulla SQUADRA (teamId / team.supplierId),
 * mai su project.supplierId. Non deve mutare il DB.
 */

export type MatrixOccupantForFilter = {
  teamId: string | null;
  teamSupplierId: string | null;
  /** Solo diagnostica: NON usare per filtrare. */
  projectSupplierId?: string | null;
  kind?: string;
};

export type PlannerMatrixFilter = {
  teamId?: string | null;
  supplierId?: string | null;
};

export function occupancyVisibleForPlannerFilter(
  occupant: MatrixOccupantForFilter,
  filter: PlannerMatrixFilter,
): boolean {
  if (filter.teamId) {
    return occupant.teamId === filter.teamId;
  }
  if (filter.supplierId) {
    return occupant.teamSupplierId === filter.supplierId;
  }
  return true;
}
