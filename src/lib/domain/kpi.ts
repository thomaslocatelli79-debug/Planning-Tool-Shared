/**
 * Calcolo KPI. Funzione pura: riceve i dati gia' filtrati per periodo e
 * restituisce tutti gli indicatori mostrati nella pagina KPI e nell'export CSV.
 */
import type {
  FinalOutcome,
  IssueCategory,
  MacroArea,
  Priority,
  ProjectStatus,
  Responsibility,
} from "./enums";
import { daysBetween, inclusiveDays } from "../utils/dates";
import { countOperationalReturns } from "./manual-planning-items";

export type KpiProject = {
  id: string;
  code: string;
  status: ProjectStatus;
  priority: Priority;
  macroArea: MacroArea;
  plannerId: string | null;
  plannerName: string | null;
  teamId: string | null;
  teamName: string | null;
  plannedStart: Date | null;
  plannedEnd: Date | null;
  durationDays: number | null;
  actualStart: Date | null;
  actualEnd: Date | null;
  actualDays: number | null;
  finalOutcome: FinalOutcome | null;
  greenLight: boolean;
  greenLightAt: Date | null;
  firstProposalAt: Date | null;
  confirmedAt: Date | null;
  revisionCount: number;
  postponementCount: number;
  readinessPercent: number;
  blockingCount: number;
  /** Responsabilita' prevalente dei blocchi aperti, se presenti. */
  blockingResponsibility: Responsibility | null;
};

export type KpiIssue = {
  id: string;
  category: IssueCategory;
  severity: string;
  status: string;
  impactsPlanning: boolean;
  responsibility: Responsibility;
  planningImpact?: string | null;
  followUpType?: string | null;
};

export type KpiReturnVisit = {
  id: string;
  type: string;
  issueId: string | null;
  status?: string | null;
  deletedAt?: Date | string | null;
};

export type KpiTeamCapacity = {
  teamId: string;
  teamName: string;
  /** Giornate lavorative teoriche disponibili nel periodo. */
  capacityDays: number;
};

export type KpiInput = {
  projects: KpiProject[];
  issues: KpiIssue[];
  teams: KpiTeamCapacity[];
  periodStart: Date;
  periodEnd: Date;
  /** Preavviso atteso per la Green Light, configurabile in Impostazioni. */
  greenLightNoticeDays?: number;
  returnVisits?: KpiReturnVisit[];
};

export type CountEntry = { key: string; label: string; value: number };

export type KpiResult = {
  plannedCount: number;
  completedCount: number;
  confirmedFirstAttemptPercent: number;
  averageRevisions: number;
  averageDaysProposalToConfirmation: number;
  greenLightAtLeast3DaysPercent: number;
  postponementCount: number;
  postponementsByCause: CountEntry[];
  lostDays: number;
  emptyTrips: number;
  issuesByCategory: CountEntry[];
  problemCount: number;
  problemsCausingReplan: number;
  problemsCausingReturn: number;
  returnsCount: number;
  snagCount: number;
  punctualityPercent: number;
  plannedDaysTotal: number;
  actualDaysTotal: number;
  teamSaturation: Array<{
    teamId: string;
    teamName: string;
    assignedDays: number;
    capacityDays: number;
    percent: number;
  }>;
  loadByMacroArea: CountEntry[];
  activitiesByTeam: CountEntry[];
  activitiesByPlanner: CountEntry[];
  blockedByResponsibility: CountEntry[];
};

function percent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 100);
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  const sum = values.reduce((acc, value) => acc + value, 0);
  return Math.round((sum / values.length) * 10) / 10;
}

function toEntries(
  map: Map<string, { label: string; value: number }>,
): CountEntry[] {
  return [...map.entries()]
    .map(([key, entry]) => ({ key, label: entry.label, value: entry.value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "it"));
}

function increment(
  map: Map<string, { label: string; value: number }>,
  key: string,
  label: string,
  amount = 1,
): void {
  const current = map.get(key);
  if (current) {
    current.value += amount;
  } else {
    map.set(key, { label, value: amount });
  }
}

export function computeKpi(input: KpiInput): KpiResult {
  const { projects, issues, teams } = input;
  const returnVisits = input.returnVisits ?? [];

  const planned = projects.filter((project) => project.plannedStart !== null);
  const completed = projects.filter((project) => project.status === "COMPLETATA");
  const confirmed = projects.filter((project) => project.confirmedAt !== null);

  const firstAttempt = confirmed.filter((project) => project.revisionCount <= 1);

  const proposalToConfirmation = confirmed
    .filter((project) => project.firstProposalAt !== null)
    .map((project) => daysBetween(project.firstProposalAt!, project.confirmedAt!))
    .filter((value) => value >= 0);

  const greenLightProjects = projects.filter(
    (project) => project.greenLight && project.greenLightAt && project.plannedStart,
  );
  const noticeDays = input.greenLightNoticeDays ?? 3;
  const greenLightInTime = greenLightProjects.filter(
    (project) => daysBetween(project.greenLightAt!, project.plannedStart!) >= noticeDays,
  );

  const postponementsByCause = new Map<string, { label: string; value: number }>();
  const issuesByCategory = new Map<string, { label: string; value: number }>();
  for (const issue of issues) {
    increment(issuesByCategory, issue.category, issue.category);
    if (issue.impactsPlanning) {
      increment(postponementsByCause, issue.category, issue.category);
    }
  }

  // Giornate perse: attivita' non eseguite (giorni pianificati persi) piu'
  // gli eventuali giorni effettivi in eccesso rispetto alla durata prevista.
  let lostDays = 0;
  let emptyTrips = 0;
  for (const project of projects) {
    if (project.finalOutcome === "NON_ESEGUITA") {
      lostDays += project.durationDays ?? 0;
      if (project.actualStart) emptyTrips += 1;
    }
    if (project.actualDays != null && project.durationDays != null) {
      lostDays += Math.max(0, project.actualDays - project.durationDays);
    }
  }
  lostDays = Math.round(lostDays * 10) / 10;

  const punctualityCandidates = completed.filter(
    (project) => project.plannedStart && project.actualStart,
  );
  const punctual = punctualityCandidates.filter(
    (project) => daysBetween(project.plannedStart!, project.actualStart!) <= 0,
  );

  const plannedDaysTotal = Math.round(
    projects.reduce((acc, project) => acc + (project.durationDays ?? 0), 0) * 10,
  ) / 10;
  const actualDaysTotal = Math.round(
    projects.reduce((acc, project) => acc + (project.actualDays ?? 0), 0) * 10,
  ) / 10;

  const assignedDaysByTeam = new Map<string, number>();
  for (const project of projects) {
    if (!project.teamId || !project.plannedStart || !project.plannedEnd) continue;
    const days = project.durationDays ?? inclusiveDays(project.plannedStart, project.plannedEnd);
    assignedDaysByTeam.set(
      project.teamId,
      (assignedDaysByTeam.get(project.teamId) ?? 0) + days,
    );
  }

  const teamSaturation = teams
    .map((team) => {
      const assignedDays = Math.round((assignedDaysByTeam.get(team.teamId) ?? 0) * 10) / 10;
      return {
        teamId: team.teamId,
        teamName: team.teamName,
        assignedDays,
        capacityDays: team.capacityDays,
        percent: percent(assignedDays, team.capacityDays),
      };
    })
    .sort((a, b) => b.percent - a.percent);

  const loadByMacroArea = new Map<string, { label: string; value: number }>();
  const activitiesByTeam = new Map<string, { label: string; value: number }>();
  const activitiesByPlanner = new Map<string, { label: string; value: number }>();
  const blockedByResponsibility = new Map<string, { label: string; value: number }>();

  for (const project of projects) {
    increment(loadByMacroArea, project.macroArea, project.macroArea);
    if (project.teamId) {
      increment(activitiesByTeam, project.teamId, project.teamName ?? project.teamId);
    }
    if (project.plannerId) {
      increment(
        activitiesByPlanner,
        project.plannerId,
        project.plannerName ?? project.plannerId,
      );
    }
    if (project.blockingCount > 0 && project.blockingResponsibility) {
      increment(
        blockedByResponsibility,
        project.blockingResponsibility,
        project.blockingResponsibility,
      );
    }
  }

  return {
    plannedCount: planned.length,
    completedCount: completed.length,
    confirmedFirstAttemptPercent: percent(firstAttempt.length, confirmed.length),
    averageRevisions: average(projects.map((project) => project.revisionCount)),
    averageDaysProposalToConfirmation: average(proposalToConfirmation),
    greenLightAtLeast3DaysPercent: percent(
      greenLightInTime.length,
      greenLightProjects.length,
    ),
    postponementCount: projects.reduce(
      (acc, project) => acc + project.postponementCount,
      0,
    ),
    postponementsByCause: toEntries(postponementsByCause),
    lostDays,
    emptyTrips,
    issuesByCategory: toEntries(issuesByCategory),
    problemCount: issues.length,
    problemsCausingReplan: issues.filter(
      (issue) => issue.impactsPlanning || issue.planningImpact === "REPLAN",
    ).length,
    problemsCausingReturn: issues.filter(
      (issue) =>
        issue.status !== "ANNULLATO" &&
        (issue.followUpType === "RITORNO" || issue.followUpType === "SNAG"),
    ).length,
    returnsCount: countOperationalReturns(returnVisits).returnsCount,
    snagCount: countOperationalReturns(returnVisits).snagCount,
    punctualityPercent: percent(punctual.length, punctualityCandidates.length),
    plannedDaysTotal,
    actualDaysTotal,
    teamSaturation,
    loadByMacroArea: toEntries(loadByMacroArea),
    activitiesByTeam: toEntries(activitiesByTeam),
    activitiesByPlanner: toEntries(activitiesByPlanner),
    blockedByResponsibility: toEntries(blockedByResponsibility),
  };
}
