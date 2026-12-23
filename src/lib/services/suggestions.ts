/**
 * Prepara i dati per "Suggerisci pianificazione".
 * L'algoritmo resta puro in `domain/scoring`: qui si leggono solo squadre,
 * disponibilita' dichiarate e assegnazioni attive.
 */
import { prisma } from "@/lib/db";
import { asAvailabilityStatus, asMacroArea, asPriority } from "@/lib/domain/coerce";
import {
  suggestPlanning,
  type Suggestion,
  type SuggestionTeam,
} from "@/lib/domain/scoring";
import { decodeList, parseListInput } from "@/lib/utils/list";
import { toDay } from "@/lib/utils/dates";
import type { ProjectDetail } from "./project-context";
import { evaluateProjectDetail, toLiftInputs } from "./project-context";

const DEFAULT_DURATION = 1;
const DEFAULT_TECHNICIANS = 2;

/** Durata e tecnici da usare per il suggerimento, con valori di ripiego. */
export function planningEstimate(project: ProjectDetail): {
  durationDays: number;
  technicians: number;
} {
  const technical = project.technicalData;
  const linesEstimate =
    technical?.productLines.reduce((sum, line) => sum + (line.estimatedDays ?? 0), 0) ?? 0;

  const durationDays =
    project.durationDays ??
    technical?.agreedDurationDays ??
    technical?.suggestedDurationDays ??
    (linesEstimate > 0 ? Math.ceil(linesEstimate) : DEFAULT_DURATION);

  const technicians =
    project.technicians ??
    technical?.suggestedTechnicians ??
    DEFAULT_TECHNICIANS;

  return { durationDays: Math.max(0.5, durationDays), technicians: Math.max(1, technicians) };
}

async function loadCandidateTeams(supplierId: string | null): Promise<SuggestionTeam[]> {
  const teams = await prisma.team.findMany({
    where: {
      deletedAt: null,
      isActive: true,
      ...(supplierId ? { supplierId } : {}),
    },
    include: {
      availabilities: { where: { deletedAt: null } },
      assignments: {
        where: {
          status: "ATTIVA",
          deletedAt: null,
          project: { deletedAt: null, status: { notIn: ["ANNULLATA", "ARCHIVIATA"] } },
        },
        include: {
          project: {
            select: {
              code: true,
              city: true,
              province: true,
              latitude: true,
              longitude: true,
            },
          },
        },
      },
    },
    orderBy: { code: "asc" },
  });

  return teams.map((team) => ({
    id: team.id,
    code: team.code,
    name: team.name,
    isActive: team.isActive,
    defaultTechnicians: team.defaultTechnicians,
    province: team.province,
    macroArea: asMacroArea(team.macroArea),
    baseCity: team.baseCity,
    skills: team.skills,
    productTypes: team.productTypes,
    availabilities: team.availabilities.map((row) => ({
      startDate: row.startDate,
      endDate: row.endDate,
      status: asAvailabilityStatus(row.status),
      technicians: row.technicians,
    })),
    assignments: team.assignments
      .filter((row) => row.projectId !== null)
      .map((row) => ({
        projectId: row.projectId,
        projectCode: row.project.code,
        projectCity: row.project.city,
        projectProvince: row.project.province,
        latitude: row.project.latitude,
        longitude: row.project.longitude,
        startDate: row.startDate,
        endDate: row.endDate,
      })),
  }));
}

/** Calcola fino a tre proposte ordinate per punteggio. */
export async function buildSuggestions(
  project: ProjectDetail,
  limit = 3,
): Promise<Suggestion[]> {
  const { readiness } = evaluateProjectDetail(project);
  const { durationDays, technicians } = planningEstimate(project);
  const teams = await loadCandidateTeams(project.supplierId);
  if (teams.length === 0) return [];

  // Le competenze speciali sono testo libero: accetta virgole e punti e virgola.
  const requiredSkills = decodeList(
    parseListInput(project.technicalData?.specialSkills ?? ""),
  );

  return suggestPlanning(
    {
      project: {
        id: project.id,
        code: project.code,
        priority: asPriority(project.priority),
        province: project.province,
        macroArea: asMacroArea(project.macroArea),
        city: project.city,
        latitude: project.latitude,
        longitude: project.longitude,
        earliestDate: project.earliestDate,
        latestDate: project.latestDate,
        customerTargetDate: project.customerTargetDate,
        requiredSkills,
        productType: project.technicalData?.mainProductType ?? null,
      },
      durationDays,
      technicians,
      readiness,
      lifts: toLiftInputs(project.lifts),
      greenLight: project.greenLight,
      teams,
      horizonStart: toDay(new Date()),
      allowWeekend: project.technicalData?.weekendWork ?? false,
    },
    limit,
  );
}
