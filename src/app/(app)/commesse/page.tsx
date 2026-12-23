import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/guard";
import { can } from "@/lib/domain/permissions";
import { PROJECT_FILTERS_COOKIE } from "@/lib/constants";
import {
  listProjects,
  loadFormOptions,
  QUICK_VIEWS,
  type ProjectFilters,
} from "@/lib/services/projects";
import {
  ButtonLink,
  Card,
  CardBody,
  EmptyState,
  PageHeader,
  TableWrapper,
  Td,
  Th,
  buttonClass,
} from "@/components/ui";
import { ProjectFiltersBar } from "@/components/domain/project-filters";
import {
  CustomerContactBadge,
  GreenLightBadge,
  IssuesBadge,
  PlanningStatusBadge,
  PriorityBadge,
  ProjectStatusBadge,
  ReadinessBadge,
} from "@/components/domain/status-badges";
import { formatRange } from "@/lib/utils/dates";

export const metadata = { title: "Projects" };

type SearchParams = Record<string, string | string[] | undefined>;

function readParam(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePermission("commesse.visualizza");
  const params = await searchParams;

  // Se non ci sono parametri, riapplica i filtri salvati nella sessione.
  if (Object.keys(params).length === 0) {
    const saved = (await cookies()).get(PROJECT_FILTERS_COOKIE)?.value;
    if (saved) redirect(`/commesse?${saved}`);
  }

  const filters: ProjectFilters = {
    q: readParam(params, "q"),
    vista: readParam(params, "vista") ?? "tutte",
    squadra: readParam(params, "squadra"),
    fornitore: readParam(params, "fornitore"),
    planner: readParam(params, "planner"),
    regione: readParam(params, "regione"),
    macroArea: readParam(params, "macroArea"),
    stato: readParam(params, "stato"),
    priorita: readParam(params, "priorita"),
    dal: readParam(params, "dal"),
    al: readParam(params, "al"),
    page: Number.parseInt(readParam(params, "pagina") ?? "1", 10) || 1,
  };

  const showAdvanced = readParam(params, "avanzati") === "1";
  const [result, options] = await Promise.all([
    listProjects(user, filters),
    loadFormOptions(user),
  ]);

  const viewLabel =
    QUICK_VIEWS.find((view) => view.key === filters.vista)?.label ?? "All";

  const pageQuery = (page: number): string => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (key === "page" || value == null || value === "") continue;
      query.set(key === "vista" ? "vista" : key, String(value));
    }
    query.set("pagina", String(page));
    if (showAdvanced) query.set("avanzati", "1");
    return `/commesse?${query.toString()}`;
  };

  return (
    <>
      <PageHeader
        title="Projects"
        description={`${result.total} projects - view "${viewLabel}"`}
        actions={
          can(user.role, "commesse.crea") ? (
            <ButtonLink href="/commesse/nuova" size="grande">
              New Project
            </ButtonLink>
          ) : null
        }
      />

      <ProjectFiltersBar
        filters={filters}
        options={options}
        showAdvanced={showAdvanced}
      />

      {result.items.length === 0 ? (
        <EmptyState
          title="No projects found"
          description="Try another view or clear the filters."
          action={
            can(user.role, "commesse.crea") ? (
              <ButtonLink href="/commesse/nuova">Create the first project</ButtonLink>
            ) : null
          }
        />
      ) : (
        <>
          {/* Elenco a schede su smartphone */}
          <div className="space-y-3 lg:hidden">
            {result.items.map((project) => (
              <Link
                key={project.id}
                href={`/commesse/${project.id}`}
                className="block rounded-xl border border-slate-200 bg-white p-3 shadow-sm hover:border-brand-600"
              >
                <p className="text-base font-bold text-slate-900">{project.code}</p>
                <p className="text-sm font-semibold text-slate-800">
                  {project.customerName}
                </p>
                <p className="text-sm text-slate-600">
                  {project.city} ({project.province})
                </p>
                <p className="mt-1 text-sm text-slate-700">
                  {formatRange(project.plannedStart, project.plannedEnd)}
                  {project.assignedTeam ? ` - ${project.assignedTeam.code}` : ""}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <ProjectStatusBadge status={project.status} />
                  <ReadinessBadge
                    percent={project.readinessPercent}
                    blocking={project.blockingCount}
                  />
                  <GreenLightBadge
                    greenLight={project.greenLight}
                    forced={project.greenLightForced}
                  />
                  <IssuesBadge count={project._count.issues} />
                </div>
              </Link>
            ))}
          </div>

          {/* Tabella su desktop */}
          <Card className="hidden lg:block">
            <CardBody className="px-0 py-0">
              <TableWrapper caption="Project list">
                  <thead>
                    <tr>
                      <Th>Project</Th>
                      <Th>Location</Th>
                      <Th>Period</Th>
                      <Th>Crew</Th>
                      <Th>Status</Th>
                      <Th>Readiness</Th>
                      <Th>Exception</Th>
                      <Th>Planner</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.items.map((project) => (
                      <tr key={project.id} className="hover:bg-slate-50">
                        <Td>
                          <Link
                            href={`/commesse/${project.id}`}
                            className="font-semibold text-brand-700 underline"
                          >
                            {project.code}
                          </Link>
                          <p className="text-slate-800">{project.customerName}</p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            <PriorityBadge priority={project.priority} />
                            <IssuesBadge count={project._count.issues} />
                          </div>
                        </Td>
                        <Td>
                          {project.city}
                          <p className="text-xs text-slate-500">
                            {project.province} - {project.region}
                          </p>
                        </Td>
                        <Td>
                          {formatRange(project.plannedStart, project.plannedEnd)}
                          <p className="text-xs text-slate-500">
                            {project.durationDays
                              ? `${project.durationDays} days`
                              : "duration to be set"}
                            {project.technicians ? ` - ${project.technicians} technicians` : ""}
                          </p>
                        </Td>
                        <Td>
                          {project.assignedTeam ? (
                            <span className="font-medium">
                              {project.assignedTeam.code}
                              <span className="block text-xs text-slate-500">
                                {project.assignedTeam.name}
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-500">To assign</span>
                          )}
                        </Td>
                        <Td>
                          <div className="flex flex-col gap-1">
                            <ProjectStatusBadge status={project.status} />
                            <PlanningStatusBadge status={project.planningStatus} />
                          </div>
                        </Td>
                        <Td>
                          <div className="flex flex-col gap-1">
                            <ReadinessBadge
                              percent={project.readinessPercent}
                              blocking={project.blockingCount}
                              overall={project.readinessStatus}
                            />
                            <CustomerContactBadge contacted={project.customerContacted} />
                          </div>
                        </Td>
                        <Td>
                          <GreenLightBadge
                            greenLight={project.greenLight}
                            forced={project.greenLightForced}
                          />
                        </Td>
                        <Td className="text-slate-700">
                          {project.planner?.fullName ?? "-"}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
              </TableWrapper>
            </CardBody>
          </Card>

          {result.totalPages > 1 ? (
            <nav
              aria-label="Pagination"
              className="mt-4 flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-sm text-slate-600">
                Page {result.page} of {result.totalPages} ({result.total} projects)
              </p>
              <div className="flex gap-2">
                {result.page > 1 ? (
                  <Link
                    href={pageQuery(result.page - 1)}
                    className={buttonClass("secondario", "normale")}
                  >
                    Previous
                  </Link>
                ) : null}
                {result.page < result.totalPages ? (
                  <Link
                    href={pageQuery(result.page + 1)}
                    className={buttonClass("secondario", "normale")}
                  >
                    Next
                  </Link>
                ) : null}
              </div>
            </nav>
          ) : null}
        </>
      )}
    </>
  );
}
