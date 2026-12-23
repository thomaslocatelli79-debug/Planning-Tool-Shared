/**
 * Supporto smart alla pianificazione: "Suggerisci pianificazione".
 *
 * Nessun modello AI. Lo scoring e' deterministico, spiegabile e compreso tra
 * 0 e 100. Ogni suggerimento riporta perche' e' consigliato e quali rischi
 * comporta. La stima logistica non pretende precisione geografica.
 */
import { addDays, getDay } from "date-fns";
import type { AvailabilityStatus, MacroArea, Priority } from "./enums";
import { estimateLogistics, haversineKm, type LogisticEstimate } from "./geo";
import type { LiftInput } from "./greenlight";
import { unresolvedBlockingLifts } from "./greenlight";
import type { ReadinessSummary } from "./readiness";
import { MACRO_AREA_LABELS } from "./labels";
import {
  daysBetween,
  formatDay,
  isAfterDay,
  isBeforeDay,
  rangesOverlap,
  toDay,
} from "../utils/dates";
import { decodeList } from "../utils/list";

export type SuggestionAvailability = {
  startDate: Date;
  endDate: Date;
  status: AvailabilityStatus;
  technicians: number;
};

export type SuggestionAssignment = {
  projectId: string;
  projectCode: string;
  projectCity: string;
  projectProvince: string;
  /** Coordinate della commessa precedente, se disponibili. */
  latitude?: number | null;
  longitude?: number | null;
  startDate: Date;
  endDate: Date;
};

export type SuggestionTeam = {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  defaultTechnicians: number;
  province: string;
  macroArea: MacroArea;
  baseCity: string;
  /** Stringa codificata con "|" (competenze). */
  skills: string;
  /** Stringa codificata con "|" (tipologie prodotto installabili). */
  productTypes: string;
  availabilities: SuggestionAvailability[];
  assignments: SuggestionAssignment[];
};

export type SuggestionProject = {
  id: string;
  code: string;
  priority: Priority;
  province: string;
  macroArea: MacroArea;
  city: string;
  latitude?: number | null;
  longitude?: number | null;
  earliestDate: Date | null;
  latestDate: Date | null;
  customerTargetDate: Date | null;
  requiredSkills: string[];
  productType: string | null;
};

export type SuggestionContext = {
  project: SuggestionProject;
  durationDays: number;
  technicians: number;
  readiness: ReadinessSummary;
  lifts: LiftInput[];
  greenLight: boolean;
  teams: SuggestionTeam[];
  /** Primo giorno valutabile (di norma oggi o la prima data utile). */
  horizonStart: Date;
  /** Ampiezza della finestra di ricerca in giorni. */
  horizonDays?: number;
  allowWeekend?: boolean;
};

export type Suggestion = {
  teamId: string;
  teamCode: string;
  teamName: string;
  startDate: Date;
  endDate: Date;
  durationDays: number;
  technicians: number;
  score: number;
  selectable: boolean;
  reasons: string[];
  risks: string[];
  logistics: LogisticEstimate;
  estimatedKm: number | null;
  originMacroArea: string;
  destinationMacroArea: string;
};

const WEIGHTS = {
  availability: 30,
  skills: 15,
  technicians: 10,
  logistics: 20,
  timeWindow: 15,
  priority: 5,
  readiness: 5,
} as const;

const isWeekend = (date: Date): boolean => {
  const day = getDay(date);
  return day === 0 || day === 6;
};

/**
 * Calcola la data di fine coprendo `durationDays` giornate lavorative.
 * Se il lavoro nel fine settimana non e' ammesso, i sabati e le domeniche
 * vengono saltati.
 */
export function computeWindowEnd(
  start: Date,
  durationDays: number,
  allowWeekend: boolean,
): Date {
  const totalDays = Math.max(1, Math.ceil(durationDays));
  let cursor = toDay(start);
  let counted = allowWeekend || !isWeekend(cursor) ? 1 : 0;
  let guard = 0;

  while (counted < totalDays && guard < 400) {
    cursor = addDays(cursor, 1);
    if (allowWeekend || !isWeekend(cursor)) counted += 1;
    guard += 1;
  }
  return cursor;
}

function availabilityFor(
  team: SuggestionTeam,
  start: Date,
  end: Date,
): { status: AvailabilityStatus | "NON_DICHIARATA"; technicians: number } {
  const relevant = team.availabilities.filter((a) =>
    rangesOverlap(start, end, a.startDate, a.endDate),
  );
  if (relevant.length === 0) {
    return { status: "NON_DICHIARATA", technicians: team.defaultTechnicians };
  }
  if (relevant.some((a) => a.status === "NON_DISPONIBILE")) {
    return { status: "NON_DISPONIBILE", technicians: 0 };
  }
  if (relevant.some((a) => a.status === "PARZIALE")) {
    const partial = relevant.filter((a) => a.status === "PARZIALE");
    const technicians = Math.min(
      ...partial.map((a) => (a.technicians > 0 ? a.technicians : team.defaultTechnicians)),
    );
    return { status: "PARZIALE", technicians };
  }
  const technicians = Math.min(
    ...relevant.map((a) => (a.technicians > 0 ? a.technicians : team.defaultTechnicians)),
  );
  return { status: "DISPONIBILE", technicians };
}

function skillMatch(team: SuggestionTeam, project: SuggestionProject) {
  const teamSkills = decodeList(team.skills).map((s) => s.toLowerCase());
  const teamProducts = decodeList(team.productTypes).map((s) => s.toLowerCase());
  const required = project.requiredSkills.map((s) => s.toLowerCase()).filter(Boolean);

  const matchedSkills = required.filter((skill) =>
    teamSkills.some((teamSkill) => teamSkill.includes(skill) || skill.includes(teamSkill)),
  );
  const productOk = project.productType
    ? teamProducts.some(
        (product) =>
          product.includes(project.productType!.toLowerCase()) ||
          project.productType!.toLowerCase().includes(product),
      )
    : true;

  const skillRatio = required.length === 0 ? 1 : matchedSkills.length / required.length;
  return {
    skillRatio,
    productOk,
    missingSkills: required.filter((skill) => !matchedSkills.includes(skill)),
  };
}

/** Assegnazione piu' vicina nel tempo, usata per stimare il trasferimento. */
function nearestNeighbour(team: SuggestionTeam, start: Date, end: Date) {
  let best: { assignment: SuggestionAssignment; gap: number } | null = null;
  for (const assignment of team.assignments) {
    const gapBefore = daysBetween(assignment.endDate, start);
    const gapAfter = daysBetween(end, assignment.startDate);
    const gap = gapBefore >= 0 ? gapBefore : gapAfter >= 0 ? gapAfter : -1;
    if (gap < 0 || gap > 7) continue;
    if (!best || gap < best.gap) best = { assignment, gap };
  }
  return best;
}

/**
 * Genera fino a `limit` suggerimenti ordinati per punteggio decrescente,
 * al massimo uno per squadra.
 */
export function suggestPlanning(
  context: SuggestionContext,
  limit = 3,
): Suggestion[] {
  const {
    project,
    durationDays,
    technicians,
    readiness,
    lifts,
    greenLight,
    teams,
  } = context;
  const horizonDays = context.horizonDays ?? 45;
  const allowWeekend = context.allowWeekend ?? false;
  const duration = Math.max(1, durationDays || 1);

  const readinessBlocked = readiness.overall === "BLOCCATA";
  const liftBlocked = unresolvedBlockingLifts(lifts).length > 0;

  const searchStart = (() => {
    const base = toDay(context.horizonStart);
    if (project.earliestDate && isBeforeDay(base, project.earliestDate)) {
      return toDay(project.earliestDate);
    }
    return base;
  })();

  const best: Suggestion[] = [];

  for (const team of teams) {
    if (!team.isActive) continue;

    let teamBest: Suggestion | null = null;

    for (let offset = 0; offset <= horizonDays; offset += 1) {
      const start = addDays(searchStart, offset);
      if (!allowWeekend && isWeekend(start)) continue;
      const end = computeWindowEnd(start, duration, allowWeekend);

      if (project.latestDate && isAfterDay(end, project.latestDate)) break;

      // Sovrapposizioni con attivita' gia' assegnate: candidato scartato.
      const overlaps = team.assignments.some((assignment) =>
        rangesOverlap(start, end, assignment.startDate, assignment.endDate),
      );
      if (overlaps) continue;

      const availability = availabilityFor(team, start, end);
      if (availability.status === "NON_DISPONIBILE") continue;

      const reasons: string[] = [];
      const risks: string[] = [];

      // --- Disponibilita' ---------------------------------------------------
      let availabilityScore: number;
      if (availability.status === "DISPONIBILE") {
        availabilityScore = WEIGHTS.availability;
        reasons.push("Squadra dichiarata disponibile nel periodo.");
      } else if (availability.status === "PARZIALE") {
        // Una disponibilita' parziale dichiarata vale piu' del silenzio: i
        // tecnici in meno sono gia' penalizzati dal peso "technicians".
        availabilityScore = WEIGHTS.availability * 0.6;
        risks.push(
          `Disponibilita' parziale: ${availability.technicians} tecnici dichiarati.`,
        );
      } else {
        availabilityScore = WEIGHTS.availability * 0.5;
        risks.push("Disponibilita' non ancora dichiarata dall'Installatore.");
      }

      // --- Competenze -------------------------------------------------------
      const { skillRatio, productOk, missingSkills } = skillMatch(team, project);
      let skillScore = WEIGHTS.skills * skillRatio * (productOk ? 1 : 0.5);
      if (skillRatio === 1 && productOk) {
        reasons.push("Competenze e tipologia prodotto compatibili.");
      } else {
        if (missingSkills.length > 0) {
          risks.push(`Competenze non dichiarate: ${missingSkills.join(", ")}.`);
        }
        if (!productOk) {
          risks.push("La squadra non dichiara questa tipologia di prodotto.");
        }
      }
      skillScore = Math.max(0, skillScore);

      // --- Tecnici ----------------------------------------------------------
      const availableTechnicians =
        availability.technicians > 0 ? availability.technicians : team.defaultTechnicians;
      let techniciansScore: number;
      if (availableTechnicians >= technicians) {
        techniciansScore = WEIGHTS.technicians;
        reasons.push(`Tecnici sufficienti (${availableTechnicians} su ${technicians}).`);
      } else {
        techniciansScore =
          WEIGHTS.technicians * (availableTechnicians / Math.max(1, technicians));
        risks.push(
          `Tecnici insufficienti: ${availableTechnicians} disponibili su ${technicians} richiesti.`,
        );
      }

      // --- Logistica --------------------------------------------------------
      const neighbour = nearestNeighbour(team, start, end);
      const originProvince = neighbour
        ? neighbour.assignment.projectProvince
        : team.province;
      const logistics = estimateLogistics(originProvince, project.province);
      const logisticsScore = WEIGHTS.logistics * (1 - logistics.penalty);
      if (logistics.penalty <= 0.2) {
        reasons.push(
          neighbour
            ? `Vicina all'attivita' del ${formatDay(neighbour.assignment.startDate)} a ${neighbour.assignment.projectCity}.`
            : `Base squadra vicina al cantiere (${team.baseCity}).`,
        );
      } else if (logistics.penalty >= 0.8) {
        risks.push(
          `${logistics.label} dalla zona di provenienza (${logistics.estimatedKmRange}).`,
        );
      }
      if (neighbour && neighbour.gap === 2) {
        reasons.push("Resta una giornata libera utile al trasferimento.");
      }

      // --- Finestra temporale e data obiettivo ------------------------------
      let timeScore = WEIGHTS.timeWindow;
      if (project.customerTargetDate) {
        const distance = Math.abs(daysBetween(project.customerTargetDate, start));
        timeScore = WEIGHTS.timeWindow * Math.max(0, 1 - distance / 30);
        if (distance <= 3) {
          reasons.push(
            `Molto vicina alla data obiettivo del cliente (${formatDay(project.customerTargetDate)}).`,
          );
        } else if (distance > 20) {
          risks.push(
            `Distante ${distance} giorni dalla data obiettivo del cliente.`,
          );
        }
      } else {
        const distance = daysBetween(searchStart, start);
        timeScore = WEIGHTS.timeWindow * Math.max(0, 1 - distance / horizonDays);
        if (distance <= 5) reasons.push("Prima finestra utile disponibile.");
      }
      if (project.latestDate) {
        const margin = daysBetween(end, project.latestDate);
        if (margin <= 2) {
          risks.push(
            `Margine ridotto rispetto all'ultima data accettabile (${formatDay(project.latestDate)}).`,
          );
        }
      }

      // --- Priorita' --------------------------------------------------------
      const urgencyDays = daysBetween(searchStart, start);
      let priorityScore = 0;
      if (project.priority === "CRITICA") {
        priorityScore = WEIGHTS.priority * Math.max(0, 1 - urgencyDays / 14);
        if (urgencyDays <= 7) reasons.push("Commessa critica pianificata subito.");
      } else if (project.priority === "ALTA") {
        priorityScore = WEIGHTS.priority * Math.max(0, 1 - urgencyDays / 25);
      } else {
        priorityScore = WEIGHTS.priority * 0.6;
      }

      // --- Readiness --------------------------------------------------------
      const readinessScore = WEIGHTS.readiness * (readiness.percent / 100);
      if (readiness.percent >= 90) reasons.push("Readiness quasi completa.");
      if (readiness.blockingOpenCount > 0) {
        risks.push(
          `${readiness.blockingOpenCount} voci bloccanti di readiness ancora aperte.`,
        );
      }

      let score =
        availabilityScore +
        skillScore +
        techniciansScore +
        logisticsScore +
        timeScore +
        priorityScore +
        readinessScore;

      // Penalizzazioni forti previste dalle regole indicative.
      if (!greenLight) score -= 8;
      if (liftBlocked) {
        score -= 12;
        risks.push("Mezzo di sollevamento obbligatorio non confermato.");
      }
      if (readinessBlocked) {
        risks.push("Readiness incompleta: avviso, la data resta selezionabile.");
      }

      const finalScore = Math.max(0, Math.min(100, Math.round(score)));

      const candidate: Suggestion = {
        teamId: team.id,
        teamCode: team.code,
        teamName: team.name,
        startDate: start,
        endDate: end,
        durationDays: duration,
        technicians: Math.min(technicians, Math.max(1, availableTechnicians)),
        score: finalScore,
        selectable: true,
        reasons,
        risks,
        logistics,
        // I chilometri sono reali solo se entrambe le commesse hanno coordinate.
        estimatedKm: neighbour
          ? haversineKm(neighbour.assignment, {
              latitude: project.latitude,
              longitude: project.longitude,
            })
          : null,
        originMacroArea: logistics.fromMacroArea
          ? MACRO_AREA_LABELS[logistics.fromMacroArea]
          : "Non determinata",
        destinationMacroArea: MACRO_AREA_LABELS[project.macroArea],
      };

      if (!teamBest || candidate.score > teamBest.score) {
        teamBest = candidate;
      }
      // Il primo slot valido con punteggio pieno e' sufficiente per la squadra.
      if (teamBest.score >= 95) break;
    }

    if (teamBest) best.push(teamBest);
  }

  return best
    .sort((a, b) => b.score - a.score || a.startDate.getTime() - b.startDate.getTime())
    .slice(0, limit);
}
