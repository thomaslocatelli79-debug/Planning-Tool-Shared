/**
 * Semantiche esplicite di allocazione planning.
 * Un Project può avere zero, una o più PlanningAssignment ATTIVA
 * solo se l'operazione è esplicita (MOVE / ADD_RESOURCE / SAME_DAY_MERGE).
 */
export const ALLOCATION_MODES = [
  "MOVE",
  "ADD_RESOURCE",
  "SAME_DAY_MERGE",
  "REMOVE",
] as const;
export type AllocationMode = (typeof ALLOCATION_MODES)[number];

export const ALLOCATION_KINDS = ["PRIMARY", "ADDITIONAL"] as const;
export type AllocationKind = (typeof ALLOCATION_KINDS)[number];

export const OPEN_PREPLANNING_STATUSES = [
  "BOZZA_PREPLANNING",
  "PREPLANNED",
  "DA_CONFERMARE",
] as const;

export const REMOVE_PLANNING_REASONS = [
  { code: "DATA_DA_RIDEFINIRE", label: "Date to be redefined" },
  { code: "CLIENTE_HA_RINVIATO", label: "Customer has postponed" },
  { code: "MATERIALE_NON_DISPONIBILE", label: "Material not available" },
  { code: "INSTALLATORE_DA_RIDEFINIRE", label: "Installer to be redefined" },
  { code: "ATTIVITA_ANNULLATA_TEMP", label: "Activity cancelled temporarily" },
  { code: "ALTRO", label: "Other", requiresText: true },
] as const;

export type RemovePlanningReasonCode =
  (typeof REMOVE_PLANNING_REASONS)[number]["code"];

export function getRemovePlanningReason(code: string) {
  return REMOVE_PLANNING_REASONS.find((r) => r.code === code) ?? null;
}

export function isRefinementAllocationMode(mode: string | null | undefined) {
  return mode === "MOVE" || mode === "ADD_RESOURCE" || mode === "SAME_DAY_MERGE";
}

export function shouldPreserveLifecycle(params: {
  isPreplanning: boolean;
  planningStatus: string;
  projectStatus: string;
}): boolean {
  if (params.isPreplanning) return true;
  if (params.planningStatus === "PREPIANIFICATA") return true;
  if (params.planningStatus === "NON_PIANIFICATA") return true;
  return (
    params.projectStatus === "BOZZA" ||
    params.projectStatus === "DA_COMPLETARE" ||
    params.projectStatus === "PRONTA_PER_PROPOSTA"
  );
}

export function statusAfterLastAllocationRemoved(currentStatus: string): string {
  if (
    currentStatus === "CONFERMATA" ||
    currentStatus === "GREEN_LIGHT" ||
    currentStatus === "PRECONFERMATA" ||
    currentStatus === "PROPOSTA" ||
    currentStatus === "CONTROPROPOSTA"
  ) {
    return "DA_COMPLETARE";
  }
  return currentStatus;
}
