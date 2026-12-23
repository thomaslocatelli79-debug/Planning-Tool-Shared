import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/guard";
import { can } from "@/lib/domain/permissions";
import { buildProjectWhere, type ProjectFilters } from "@/lib/services/projects";
import {
  MACRO_AREA_LABELS,
  PLANNING_STATUS_LABELS,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  READINESS_OVERALL_LABELS,
} from "@/lib/domain/labels";
import {
  asMacroArea,
  asPlanningStatus,
  asPriority,
  asProjectStatus,
  asReadinessOverall,
} from "@/lib/domain/coerce";
import { csvResponse, toCsv } from "@/lib/utils/csv";
import { formatDay } from "@/lib/utils/dates";

/** Export CSV dell'elenco commesse con i filtri correnti. */
export async function GET(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "commesse.visualizza")) {
    return new Response("Access denied.", { status: 403 });
  }

  const url = new URL(request.url);
  const filters: ProjectFilters = {
    q: url.searchParams.get("q") ?? undefined,
    vista: url.searchParams.get("vista") ?? undefined,
    squadra: url.searchParams.get("squadra") ?? undefined,
    fornitore: url.searchParams.get("fornitore") ?? undefined,
    planner: url.searchParams.get("planner") ?? undefined,
    regione: url.searchParams.get("regione") ?? undefined,
    macroArea: url.searchParams.get("area") ?? undefined,
    stato: url.searchParams.get("stato") ?? undefined,
    priorita: url.searchParams.get("priorita") ?? undefined,
    dal: url.searchParams.get("dal") ?? undefined,
    al: url.searchParams.get("al") ?? undefined,
  };

  const projects = await prisma.project.findMany({
    where: buildProjectWhere(user, filters),
    include: {
      planner: { select: { fullName: true } },
      assignedTeam: { select: { code: true, name: true } },
      supplier: { select: { name: true } },
    },
    orderBy: [{ plannedStart: "asc" }, { code: "asc" }],
    take: 2000,
  });

  const headers = [
    "Code",
    "Customer",
    "Title",
    "City",
    "Province",
    "Region",
    "Macro area",
    "Priority",
    "Status",
    "Planning",
    "Readiness",
    "Readiness %",
    "Blocks",
    "Execution confirmation (historical)",
    "Start",
    "End",
    "Days",
    "Technicians",
    "Crew",
    "Supplier",
    "Planner",
    "Customer target date",
  ];

  const rows = projects.map((project) => [
    project.code,
    project.customerName,
    project.title,
    project.city,
    project.province,
    project.region,
    MACRO_AREA_LABELS[asMacroArea(project.macroArea)],
    PRIORITY_LABELS[asPriority(project.priority)],
    PROJECT_STATUS_LABELS[asProjectStatus(project.status)],
    PLANNING_STATUS_LABELS[asPlanningStatus(project.planningStatus)],
    READINESS_OVERALL_LABELS[asReadinessOverall(project.readinessStatus)],
    project.readinessPercent,
    project.blockingCount,
    project.greenLight ? "Yes" : "No",
    project.plannedStart ? formatDay(project.plannedStart) : "",
    project.plannedEnd ? formatDay(project.plannedEnd) : "",
    project.durationDays ?? "",
    project.technicians ?? "",
    project.assignedTeam ? `${project.assignedTeam.code} - ${project.assignedTeam.name}` : "",
    project.supplier?.name ?? "",
    project.planner?.fullName ?? "",
    project.customerTargetDate ? formatDay(project.customerTargetDate) : "",
  ]);

  return csvResponse("commesse.csv", toCsv(headers, rows));
}
