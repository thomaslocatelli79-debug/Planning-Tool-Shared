/**
 * Motore di controlli deterministico.
 *
 * Nessuna AI, nessun servizio esterno: date, disponibilita', readiness e mezzi
 * vengono confrontati con regole esplicite. I risultati sono classificati in
 * BLOCCO, RISCHIO, AVVISO, INFORMAZIONE. Un BLOCCO impedisce la conferma
 * ordinaria; Operations Manager e Admin possono fare override motivato.
 */
import type {
  AvailabilityStatus,
  CheckSeverity,
  MacroArea,
  PlanningStatus,
  Priority,
  ProjectStatus,
} from "./enums";
import { estimateLogistics } from "./geo";
import type { LiftInput } from "./greenlight";
import { unresolvedBlockingLifts } from "./greenlight";
import { LIFT_TYPE_LABELS } from "./labels";
import type { ReadinessSummary } from "./readiness";
import {
  daysBetween,
  formatDay,
  inclusiveDays,
  isAfterDay,
  isBeforeDay,
  rangesIdentical,
  rangesOverlap,
} from "../utils/dates";

export type Check = {
  code: string;
  severity: CheckSeverity;
  title: string;
  detail: string;
  hint?: string;
};

export type CandidatePlan = {
  teamId: string | null;
  startDate: Date;
  endDate: Date;
  technicians: number | null;
  durationDays: number | null;
};

export type CheckProject = {
  id: string;
  code: string;
  priority: Priority;
  status: ProjectStatus;
  planningStatus: PlanningStatus;
  greenLight: boolean;
  earliestDate: Date | null;
  latestDate: Date | null;
  /** Vincolo contrattuale: solo allora la finestra date è un BLOCCO capacità. */
  hasContractConstraint?: boolean;
  province: string;
  macroArea: MacroArea;
  city: string;
};

export type CheckTeam = {
  id: string;
  code: string;
  name: string;
  defaultTechnicians: number;
  isActive: boolean;
  province: string;
  macroArea: MacroArea;
};

export type CheckAvailability = {
  startDate: Date;
  endDate: Date;
  status: AvailabilityStatus;
  technicians: number;
  reason?: string | null;
};

export type CheckAssignment = {
  projectId: string;
  projectCode: string;
  projectCity: string;
  projectProvince: string;
  teamId: string;
  startDate: Date;
  endDate: Date;
};

export type CheckReadinessItem = {
  code: string;
  label: string;
  state: string;
  isBlocking: boolean;
};

export type CheckContext = {
  candidate: CandidatePlan;
  project: CheckProject;
  team: CheckTeam | null;
  readiness: ReadinessSummary;
  readinessItems: CheckReadinessItem[];
  lifts: LiftInput[];
  /** Disponibilita' dichiarate per la squadra candidata. */
  availabilities: CheckAvailability[];
  /** Assegnazioni attive della squadra su altre commesse. */
  otherAssignments: CheckAssignment[];
  /** Planner ha autorizzato esplicitamente due commesse nello stesso giorno. */
  allowSameDayMerge?: boolean;
};

function readinessState(
  items: CheckReadinessItem[],
  code: string,
): string | null {
  return items.find((item) => item.code === code)?.state ?? null;
}

/** Esegue tutti i controlli previsti e restituisce l'elenco ordinato. */
export function runPlanningChecks(context: CheckContext): Check[] {
  const checks: Check[] = [];
  const { candidate, project, team, readiness, readinessItems, lifts } = context;

  // --- Squadra e durata -----------------------------------------------------
  if (!candidate.teamId || !team) {
    checks.push({
      code: "SQUADRA_ASSENTE",
      severity: "BLOCCO",
      title: "Crew not assigned",
      detail: "No crew has been set for this activity.",
      hint: "The Installer must assign a crew.",
    });
  } else if (!team.isActive) {
    checks.push({
      code: "SQUADRA_DISATTIVATA",
      severity: "BLOCCO",
      title: "Crew not active",
      detail: `Crew ${team.code} - ${team.name} is no longer active.`,
      hint: "Choose an active crew or reactivate this crew.",
    });
  }

  if (!candidate.durationDays || candidate.durationDays <= 0) {
    checks.push({
      code: "DURATA_ASSENTE",
      severity: "BLOCCO",
      title: "Duration not set",
      detail: "A duration in days is required to check real capacity.",
    });
  }

  if (isAfterDay(candidate.startDate, candidate.endDate)) {
    checks.push({
      code: "PERIODO_NON_VALIDO",
      severity: "BLOCCO",
      title: "Invalid period",
      detail: "The end date is before the start date.",
    });
  }

  // --- Finestra temporale della commessa -----------------------------------
  // Note #005A: "prima data utile" / ultima data sono preferenze operative,
  // non capacità. Bloccano solo se il vincolo è contrattuale esplicito.
  if (project.earliestDate && isBeforeDay(candidate.startDate, project.earliestDate)) {
    checks.push({
      code: "DATA_PRIMA_DI_PRIMA_DATA_UTILE",
      severity: project.hasContractConstraint ? "BLOCCO" : "AVVISO",
      title: "Date is before the earliest usable date",
      detail: `The earliest usable date is ${formatDay(project.earliestDate)}.`,
      hint: project.hasContractConstraint
        ? "Contract constraint: this date cannot be brought forward."
        : "Operational note: the crew is free, so the date stays selectable.",
    });
  }

  if (project.latestDate && isAfterDay(candidate.endDate, project.latestDate)) {
    checks.push({
      code: "DATA_OLTRE_ULTIMA_DATA",
      severity: project.hasContractConstraint ? "BLOCCO" : "AVVISO",
      title: "Date is after the latest acceptable date",
      detail: `The latest acceptable date is ${formatDay(project.latestDate)}.`,
      hint: project.hasContractConstraint
        ? "Contract constraint: this date cannot be exceeded."
        : "Operational note: it does not block replanning when capacity is free.",
    });
  }

  // --- Doppia assegnazione e sovrapposizioni -------------------------------
  if (candidate.teamId) {
    const overlapping = context.otherAssignments.filter(
      (assignment) =>
        assignment.teamId === candidate.teamId &&
        assignment.projectId !== project.id &&
        rangesOverlap(
          candidate.startDate,
          candidate.endDate,
          assignment.startDate,
          assignment.endDate,
        ),
    );

    for (const assignment of overlapping) {
      const identical = rangesIdentical(
        candidate.startDate,
        candidate.endDate,
        assignment.startDate,
        assignment.endDate,
      );
      checks.push({
        code: identical ? "DOPPIA_ASSEGNAZIONE" : "SOVRAPPOSIZIONE_PARZIALE",
        severity: context.allowSameDayMerge ? "AVVISO" : "BLOCCO",
        title: identical
          ? "Double assignment of the same crew"
          : "Partial overlap",
        detail: `The crew is already booked on project ${assignment.projectCode} (${assignment.projectCity}) from ${formatDay(assignment.startDate)} to ${formatDay(assignment.endDate)}.`,
        hint: context.allowSameDayMerge
          ? "Same-day merge authorised by the Planner."
          : "Move one of the two activities, change crew, or merge them explicitly.",
      });
    }

    // --- Disponibilita' dichiarata ----------------------------------------
    const relevant = context.availabilities.filter((availability) =>
      rangesOverlap(
        candidate.startDate,
        candidate.endDate,
        availability.startDate,
        availability.endDate,
      ),
    );

    const unavailable = relevant.filter((a) => a.status === "NON_DISPONIBILE");
    for (const period of unavailable) {
      checks.push({
        code: "SQUADRA_NON_DISPONIBILE",
        severity: "BLOCCO",
        title: "Crew declared unavailable",
        detail: `Unavailable from ${formatDay(period.startDate)} to ${formatDay(period.endDate)}${period.reason ? `: ${period.reason}` : "."}`,
      });
    }

    const partial = relevant.filter((a) => a.status === "PARZIALE");
    for (const period of partial) {
      checks.push({
        code: "SQUADRA_PARZIALMENTE_DISPONIBILE",
        severity: "RISCHIO",
        title: "Crew only partly available",
        detail: `From ${formatDay(period.startDate)} to ${formatDay(period.endDate)} the crew is only partly available (${period.technicians} technicians).`,
      });
    }

    // --- Capacita' in tecnici ---------------------------------------------
    const requested = candidate.technicians ?? team?.defaultTechnicians ?? 0;
    const declared = relevant
      .filter((a) => a.status !== "NON_DISPONIBILE")
      .map((a) => a.technicians)
      .filter((value) => value > 0);
    const availableTechnicians =
      declared.length > 0
        ? Math.min(...declared)
        : (team?.defaultTechnicians ?? requested);

    if (requested > availableTechnicians) {
      checks.push({
        code: "TECNICI_INSUFFICIENTI",
        severity: "RISCHIO",
        title: "Requested technicians exceed those available",
        detail: `Richiesti ${requested} tecnici, disponibili ${availableTechnicians}.`,
        hint: "Reduce the technicians, extend the duration, or change crew.",
      });
    }

    // --- Efficienza logistica --------------------------------------------
    const neighbours = context.otherAssignments
      .filter((assignment) => assignment.teamId === candidate.teamId)
      .map((assignment) => ({
        ...assignment,
        gapBefore: daysBetween(assignment.endDate, candidate.startDate),
        gapAfter: daysBetween(candidate.endDate, assignment.startDate),
      }));

    const previous = neighbours
      .filter((n) => n.gapBefore >= 0 && n.gapBefore <= 3)
      .sort((a, b) => a.gapBefore - b.gapBefore)[0];
    const next = neighbours
      .filter((n) => n.gapAfter >= 0 && n.gapAfter <= 3)
      .sort((a, b) => a.gapAfter - b.gapAfter)[0];

    for (const [neighbour, direction] of [
      [previous, "previous"] as const,
      [next, "next"] as const,
    ]) {
      if (!neighbour) continue;
      const logistics = estimateLogistics(neighbour.projectProvince, project.province);
      if (logistics.level === "ALTO" || logistics.level === "MOLTO_ALTO") {
        checks.push({
          code: "TRASFERIMENTO_INEFFICIENTE",
          severity: "AVVISO",
          title: "Geographic move may be inefficient",
          detail: `The ${direction} activity is in ${neighbour.projectCity} (${neighbour.projectProvince}): ${logistics.label.toLowerCase()}, ${logistics.estimatedKmRange}.`,
          hint: "Indicative logistics estimate, calculated without map services.",
        });
      }
    }

    const gapDays = previous?.gapBefore;
    if (typeof gapDays === "number" && gapDays === 2) {
      checks.push({
        code: "GIORNO_LIBERO_TRASFERIMENTO",
        severity: "INFORMAZIONE",
        title: "Free day useful for travel",
        detail:
          "A free day remains between the previous activity and this one, useful for travel.",
      });
    }
  }

  // --- Readiness / esecuzione (Note #005) ---------------------------------
  // Queste voci influenzano Green Light, NON la capacita' di pianificare.
  if (!readiness.customerContacted) {
    checks.push({
      code: "CLIENTE_NON_CONTATTATO",
      severity: "AVVISO",
      title: "Customer not contacted",
      detail: "The end customer must be contacted by the company.",
      hint: "This does not prevent changing the date or the crew.",
    });
  }

  if (readiness.blockingOpenCount > 0) {
    checks.push({
      code: "READINESS_BLOCCANTE",
      severity: "AVVISO",
      title: "Readiness still has open items",
      detail: `${readiness.blockingOpenCount} items still to close (readiness at ${readiness.percent}%).`,
      hint: "This blocks ordinary Force Planning, not replanning.",
    });
  }

  const materialState = readinessState(readinessItems, "MATERIALE_DISPONIBILE");
  if (materialState === "ROSSO" || materialState === "GIALLO") {
    checks.push({
      code: "MATERIALE_NON_DISPONIBILE",
      severity: "AVVISO",
      title: "Material not available",
      detail:
        materialState === "ROSSO"
          ? "The material is not available: the crew cannot start."
          : "Material availability is not confirmed yet.",
      hint: "Execution warning, not a capacity block.",
    });
  }

  const civilWorksState = readinessState(readinessItems, "OPERE_CIVILI");
  if (civilWorksState === "ROSSO" || civilWorksState === "GIALLO") {
    checks.push({
      code: "OPERE_CIVILI_INCOMPLETE",
      severity: "AVVISO",
      title: "Civil works incomplete",
      detail: "Preliminary works the customer is responsible for are not complete.",
      hint: "Execution warning, not a capacity block.",
    });
  }

  const accessState = readinessState(readinessItems, "ACCESSO_AUTORIZZATO");
  if (accessState === "ROSSO") {
    checks.push({
      code: "ACCESSO_NON_AUTORIZZATO",
      severity: "AVVISO",
      title: "Site access not authorised",
      detail: "Without access authorisation the activity cannot start.",
      hint: "Execution warning, not a capacity block.",
    });
  }

  // --- Mezzi di sollevamento -----------------------------------------------
  for (const lift of unresolvedBlockingLifts(lifts)) {
    const typeLabel =
      LIFT_TYPE_LABELS[lift.type as keyof typeof LIFT_TYPE_LABELS] ?? lift.type;
    checks.push({
      code: "MEZZO_NON_CONFERMATO",
      severity: "AVVISO",
      title: "Required lifting equipment not confirmed",
      detail: `${typeLabel}: status not confirmed.`,
      hint: "Missing for execution; it does not prevent a planning change.",
    });
  }

  // --- Criticita' e modifiche ----------------------------------------------
  if (
    project.priority === "CRITICA" &&
    project.planningStatus !== "CONFERMATA" &&
    project.planningStatus !== "IN_CORSO" &&
    project.planningStatus !== "COMPLETATA"
  ) {
    checks.push({
      code: "COMMESSA_CRITICA_NON_CONFERMATA",
      severity: "RISCHIO",
      title: "Critical project not confirmed",
      detail: "The project is critical but planning is not confirmed yet.",
    });
  }

  if (project.greenLight) {
    checks.push({
      code: "MODIFICA_DOPO_GREEN_LIGHT",
      severity: "RISCHIO",
      title: "Change to planning that is already confirmed",
      detail:
        "This project is already confirmed: the change must be communicated to the customer and the crew.",
    });
  }

  // --- Coerenza durata / periodo ------------------------------------------
  if (candidate.durationDays && candidate.durationDays > 0) {
    const span = inclusiveDays(candidate.startDate, candidate.endDate);
    if (candidate.durationDays > span) {
      checks.push({
        code: "DURATA_SUPERIORE_AL_PERIODO",
        severity: "RISCHIO",
        title: "Duration longer than the stated period",
        detail: `Declared duration ${candidate.durationDays} days, period of ${span} days.`,
      });
    } else if (span - candidate.durationDays >= 2) {
      checks.push({
        code: "PERIODO_PIU_AMPIO_DELLA_DURATA",
        severity: "INFORMAZIONE",
        title: "Period longer than the duration",
        detail: `The period covers ${span} days for ${candidate.durationDays} working days.`,
      });
    }
  }

  return sortChecks(checks);
}

const SEVERITY_ORDER: Record<CheckSeverity, number> = {
  BLOCCO: 0,
  RISCHIO: 1,
  AVVISO: 2,
  INFORMAZIONE: 3,
};

export function sortChecks(checks: Check[]): Check[] {
  return [...checks].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity],
  );
}

export function hasBlockingChecks(checks: Check[]): boolean {
  return checks.some((check) => check.severity === "BLOCCO");
}

export function countBySeverity(checks: Check[]): Record<CheckSeverity, number> {
  return {
    BLOCCO: checks.filter((c) => c.severity === "BLOCCO").length,
    RISCHIO: checks.filter((c) => c.severity === "RISCHIO").length,
    AVVISO: checks.filter((c) => c.severity === "AVVISO").length,
    INFORMAZIONE: checks.filter((c) => c.severity === "INFORMAZIONE").length,
  };
}
