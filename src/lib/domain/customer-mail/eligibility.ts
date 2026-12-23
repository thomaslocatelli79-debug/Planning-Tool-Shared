import {
  CUSTOMER_MAIL_MILESTONES,
  type CustomerMailMilestone,
  type CustomerMailSnapshot,
} from "./types";

export function hasCustomerCausedOpenIssue(
  snapshot: Pick<CustomerMailSnapshot, "customerIssues">,
): boolean {
  return snapshot.customerIssues.length > 0;
}

/** Milestone coerenti con lo stato operativo della commessa. */
export function eligibleMilestones(
  snapshot: CustomerMailSnapshot,
): CustomerMailMilestone[] {
  const out: CustomerMailMilestone[] = [];
  if (
    snapshot.projectStatus === "COMPLETATA" ||
    snapshot.projectStatus === "ARCHIVIATA"
  ) {
    out.push("COMPLETION");
  } else if (snapshot.isPreplanning) {
    out.push("PREPLANNING");
  } else if (snapshot.plannedStart) {
    out.push("INSTALLATION_PLANNED");
  }
  if (hasCustomerCausedOpenIssue(snapshot)) out.push("CUSTOMER_PROBLEM");
  return out;
}

export const NO_ELIGIBLE_CUSTOMER_MAIL_MESSAGE =
  "No customer communication to prepare at this stage";

/**
 * Priorità tra milestone coerenti:
 * commessa completata → COMPLETION, salvo apertura esplicita dal problema;
 * altrimenti CUSTOMER_PROBLEM > INSTALLATION_PLANNED > PREPLANNING.
 * La completezza della scheda operativa non entra nel calcolo.
 */
export function suggestMilestone(
  snapshot: CustomerMailSnapshot,
  preferProblem = false,
): CustomerMailMilestone | null {
  const eligible = eligibleMilestones(snapshot);
  if (eligible.length === 0) return null;
  if (eligible.includes("COMPLETION")) {
    if (preferProblem && eligible.includes("CUSTOMER_PROBLEM")) {
      return "CUSTOMER_PROBLEM";
    }
    return "COMPLETION";
  }
  if (eligible.includes("CUSTOMER_PROBLEM")) return "CUSTOMER_PROBLEM";
  if (eligible.includes("INSTALLATION_PLANNED")) return "INSTALLATION_PLANNED";
  if (eligible.includes("PREPLANNING")) return "PREPLANNING";
  return eligible[0] ?? null;
}

export function isMilestoneEligible(
  snapshot: CustomerMailSnapshot,
  milestone: CustomerMailMilestone,
): boolean {
  return eligibleMilestones(snapshot).includes(milestone);
}

export function allMilestones(): CustomerMailMilestone[] {
  return [...CUSTOMER_MAIL_MILESTONES];
}
