import { subDays } from "date-fns";
import { getCurrentUser } from "@/lib/auth/guard";
import { isInstallerRole } from "@/lib/domain/enums";
import { can } from "@/lib/domain/permissions";
import { loadKpi } from "@/lib/services/kpi";
import {
  FINAL_OUTCOME_LABELS,
  MACRO_AREA_LABELS,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  RESPONSIBILITY_LABELS,
} from "@/lib/domain/labels";
import { csvResponse, toCsv } from "@/lib/utils/csv";
import { formatDay, toDay } from "@/lib/utils/dates";

/** Export CSV delle commesse filtrate nella pagina KPI. */
export async function GET(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "kpi.visualizza")) {
    return new Response("Access denied.", { status: 403 });
  }

  const url = new URL(request.url);
  const to = url.searchParams.get("al") ? toDay(url.searchParams.get("al")!) : toDay(new Date());
  const from = url.searchParams.get("dal")
    ? toDay(url.searchParams.get("dal")!)
    : toDay(subDays(to, 90));

  const { projects, result, greenLightNoticeDays } = await loadKpi({
    from,
    to,
    macroArea: url.searchParams.get("area") ?? undefined,
    plannerId: url.searchParams.get("planner") ?? undefined,
    teamId: url.searchParams.get("squadra") ?? undefined,
    supplierId:
      isInstallerRole(user.role) && user.supplierId
        ? user.supplierId
        : undefined,
  });

  const headers = [
    "Code",
    "Status",
    "Priority",
    "Macro area",
    "Planner",
    "Crew",
    "Planned start",
    "Planned end",
    "Planned days",
    "Actual start",
    "Actual end",
    "Actual days",
    "Outcome",
    "Execution confirmation (historical)",
    "Execution confirmation date",
    "Revisions",
    "Postponements",
    "Readiness %",
    "Open blocks",
    "Block responsibility",
  ];

  const rows = projects.map((project) => [
    project.code,
    PROJECT_STATUS_LABELS[project.status],
    PRIORITY_LABELS[project.priority],
    MACRO_AREA_LABELS[project.macroArea],
    project.plannerName ?? "",
    project.teamName ?? "",
    project.plannedStart ? formatDay(project.plannedStart) : "",
    project.plannedEnd ? formatDay(project.plannedEnd) : "",
    project.durationDays ?? "",
    project.actualStart ? formatDay(project.actualStart) : "",
    project.actualEnd ? formatDay(project.actualEnd) : "",
    project.actualDays ?? "",
    project.finalOutcome ? FINAL_OUTCOME_LABELS[project.finalOutcome] : "",
    project.greenLight ? "Yes" : "No",
    project.greenLightAt ? formatDay(project.greenLightAt) : "",
    project.revisionCount,
    project.postponementCount,
    project.readinessPercent,
    project.blockingCount,
    project.blockingResponsibility
      ? RESPONSIBILITY_LABELS[project.blockingResponsibility]
      : "",
  ]);

  // Riepilogo indicatori in coda, per non perdere il contesto del filtro.
  rows.push([]);
  rows.push(["PERIOD SUMMARY", `${formatDay(from)} - ${formatDay(to)}`]);
  rows.push(["Projects planned", result.plannedCount]);
  rows.push(["Completed", result.completedCount]);
  rows.push([
    "Confirmed at the first attempt %",
    result.confirmedFirstAttemptPercent,
  ]);
  rows.push(["Average revisions", result.averageRevisions]);
  rows.push([
    "Average days from proposal to confirmation",
    result.averageDaysProposalToConfirmation,
  ]);
  rows.push([
    `Execution confirmed at least ${greenLightNoticeDays} days ahead % (historical)`,
    result.greenLightAtLeast3DaysPercent,
  ]);
  rows.push(["Days lost", result.lostDays]);
  rows.push(["Wasted trips", result.emptyTrips]);
  rows.push(["Start punctuality %", result.punctualityPercent]);

  const fileName = `kpi-${formatDay(from).replaceAll("/", "-")}_${formatDay(to).replaceAll("/", "-")}.csv`;
  return csvResponse(fileName, toCsv(headers, rows));
}
