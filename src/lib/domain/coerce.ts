/**
 * Conversione sicura dei campi String del database nei tipi chiusi del
 * dominio. Se il valore non e' previsto si usa il fallback, senza mai
 * ricorrere a "any".
 */
import {
  ACTIVITY_UPDATE_TYPES,
  AVAILABILITY_STATUSES,
  CHECK_SEVERITIES,
  COMPLEXITIES,
  FINAL_OUTCOMES,
  ISSUE_CATEGORIES,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  LIFT_STATUSES,
  LIFT_TYPES,
  MACRO_AREAS,
  PLANNING_STATUSES,
  PRIORITIES,
  PROJECT_STATUSES,
  PROPOSAL_KINDS,
  PROPOSAL_STATUSES,
  READINESS_OVERALLS,
  READINESS_STATES,
  RESPONSIBILITIES,
  ROLES,
  type ActivityUpdateType,
  type AvailabilityStatus,
  type CheckSeverity,
  type Complexity,
  type FinalOutcome,
  type IssueCategory,
  type IssueSeverity,
  type IssueStatus,
  type LiftStatus,
  type LiftType,
  type MacroArea,
  type PlanningStatus,
  type Priority,
  type ProjectStatus,
  type ProposalKind,
  type ProposalStatus,
  type ReadinessOverall,
  type ReadinessState,
  type Responsibility,
  type Role,
} from "./enums";

function coerce<T extends string>(
  values: readonly T[],
  value: string | null | undefined,
  fallback: T,
): T {
  if (value && (values as readonly string[]).includes(value)) return value as T;
  return fallback;
}

export const asRole = (v: string | null | undefined): Role =>
  coerce(ROLES, v, "VIEWER");
export const asMacroArea = (v: string | null | undefined): MacroArea =>
  coerce(MACRO_AREAS, v, "NORD");
export const asPriority = (v: string | null | undefined): Priority =>
  coerce(PRIORITIES, v, "NORMALE");
export const asProjectStatus = (v: string | null | undefined): ProjectStatus =>
  coerce(PROJECT_STATUSES, v, "BOZZA");
export const asPlanningStatus = (v: string | null | undefined): PlanningStatus =>
  coerce(PLANNING_STATUSES, v, "NON_PIANIFICATA");
export const asReadinessState = (v: string | null | undefined): ReadinessState =>
  coerce(READINESS_STATES, v, "GIALLO");
export const asReadinessOverall = (
  v: string | null | undefined,
): ReadinessOverall => coerce(READINESS_OVERALLS, v, "NON_AVVIATA");
export const asResponsibility = (v: string | null | undefined): Responsibility =>
  coerce(RESPONSIBILITIES, v, "AZIENDA");
export const asAvailabilityStatus = (
  v: string | null | undefined,
): AvailabilityStatus => coerce(AVAILABILITY_STATUSES, v, "DISPONIBILE");
export const asLiftType = (v: string | null | undefined): LiftType =>
  coerce(LIFT_TYPES, v, "ALTRO");
export const asLiftStatus = (v: string | null | undefined): LiftStatus =>
  coerce(LIFT_STATUSES, v, "DA_DEFINIRE");
export const asProposalKind = (v: string | null | undefined): ProposalKind =>
  coerce(PROPOSAL_KINDS, v, "PROPOSTA");
export const asProposalStatus = (v: string | null | undefined): ProposalStatus =>
  coerce(PROPOSAL_STATUSES, v, "IN_ATTESA");
export const asIssueCategory = (v: string | null | undefined): IssueCategory =>
  coerce(ISSUE_CATEGORIES, v, "ALTRO");
export const asIssueSeverity = (v: string | null | undefined): IssueSeverity =>
  coerce(ISSUE_SEVERITIES, v, "MEDIA");
export const asIssueStatus = (v: string | null | undefined): IssueStatus =>
  coerce(ISSUE_STATUSES, v, "APERTO");
export const asActivityUpdateType = (
  v: string | null | undefined,
): ActivityUpdateType => coerce(ACTIVITY_UPDATE_TYPES, v, "NOTA");
export const asComplexity = (v: string | null | undefined): Complexity =>
  coerce(COMPLEXITIES, v, "MEDIA");
export const asCheckSeverity = (v: string | null | undefined): CheckSeverity =>
  coerce(CHECK_SEVERITIES, v, "INFORMAZIONE");
export const asFinalOutcome = (
  v: string | null | undefined,
): FinalOutcome | null =>
  v && (FINAL_OUTCOMES as readonly string[]).includes(v)
    ? (v as FinalOutcome)
    : null;
