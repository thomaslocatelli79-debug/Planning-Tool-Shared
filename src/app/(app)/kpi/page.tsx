import Link from "next/link";
import { subDays } from "date-fns";
import { requirePermission } from "@/lib/auth/guard";
import { isInstallerRole } from "@/lib/domain/enums";
import { loadKpi } from "@/lib/services/kpi";
import { loadInstallationKpi } from "@/lib/services/installation-kpi";
import { loadFormOptions } from "@/lib/services/projects";
import { BarChart } from "@/components/ui/bar-chart";
import {
  Breadcrumb,
  Card,
  CardBody,
  CardHeader,
  Field,
  PageHeader,
  Select,
  StatItem,
  TextInput,
  buttonClass,
} from "@/components/ui";
import {
  ISSUE_CATEGORY_LABELS,
  MACRO_AREA_LABELS,
  RESPONSIBILITY_LABELS,
} from "@/lib/domain/labels";
import { asIssueCategory, asMacroArea, asResponsibility } from "@/lib/domain/coerce";
import { formatDay, toDateInputValue, toDay } from "@/lib/utils/dates";

export const metadata = { title: "KPI" };

type SearchParams = {
  dal?: string;
  al?: string;
  area?: string;
  planner?: string;
  squadra?: string;
  fornitore?: string;
  prodotto?: string;
};

export default async function KpiPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePermission("kpi.visualizza");
  const params = await searchParams;

  const to = params.al ? toDay(params.al) : toDay(new Date());
  const from = params.dal ? toDay(params.dal) : toDay(subDays(to, 90));

  const installerSupplierId =
    isInstallerRole(user.role) && user.supplierId ? user.supplierId : undefined;
  const installationSupplierId = installerSupplierId ?? (params.fornitore || undefined);

  const [data, options, installation] = await Promise.all([
    loadKpi({
      from,
      to,
      macroArea: params.area || undefined,
      plannerId: params.planner || undefined,
      teamId: params.squadra || undefined,
      supplierId: installerSupplierId,
    }),
    loadFormOptions(user),
    loadInstallationKpi({
      from,
      to,
      macroArea: params.area || undefined,
      plannerId: params.planner || undefined,
      teamId: params.squadra || undefined,
      supplierId: installationSupplierId,
      productCode: params.prodotto || undefined,
    }),
  ]);

  const kpi = data.result;

  const exportQuery = new URLSearchParams({
    dal: toDateInputValue(from),
    al: toDateInputValue(to),
    ...(params.area ? { area: params.area } : {}),
    ...(params.planner ? { planner: params.planner } : {}),
    ...(params.squadra ? { squadra: params.squadra } : {}),
    ...(params.fornitore ? { fornitore: params.fornitore } : {}),
    ...(params.prodotto ? { prodotto: params.prodotto } : {}),
  }).toString();

  return (
    <>
      <PageHeader
        title="KPI and reports"
        description={`Period analysed: ${formatDay(from)} – ${formatDay(to)}.`}
        breadcrumb={
          <Breadcrumb
            items={[{ label: "Dashboard", href: "/dashboard" }, { label: "KPI" }]}
          />
        }
        actions={
          <a
            href={`/api/export/kpi?${exportQuery}`}
            className={buttonClass("secondario", "normale")}
          >
            Export CSV
          </a>
        }
      />

      <Card className="mb-4">
        <CardBody>
          <form method="get" action="/kpi" className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Field label="From" htmlFor="dal">
              <TextInput id="dal" name="dal" type="date" defaultValue={toDateInputValue(from)} />
            </Field>
            <Field label="To" htmlFor="al">
              <TextInput id="al" name="al" type="date" defaultValue={toDateInputValue(to)} />
            </Field>
            <Field label="Macro-area" htmlFor="area">
              <Select id="area" name="area" defaultValue={params.area ?? ""}>
                <option value="">All</option>
                {(Object.keys(MACRO_AREA_LABELS) as Array<keyof typeof MACRO_AREA_LABELS>).map(
                  (area) => (
                    <option key={area} value={area}>
                      {MACRO_AREA_LABELS[area]}
                    </option>
                  ),
                )}
              </Select>
            </Field>
            <Field label="Planner" htmlFor="planner">
              <Select id="planner" name="planner" defaultValue={params.planner ?? ""}>
                <option value="">All</option>
                {options.planners.map((planner) => (
                  <option key={planner.id} value={planner.id}>
                    {planner.fullName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Crew" htmlFor="squadra">
              <Select id="squadra" name="squadra" defaultValue={params.squadra ?? ""}>
                <option value="">All</option>
                {options.teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.code} - {team.name}
                  </option>
                ))}
              </Select>
            </Field>
            {installerSupplierId ? null : (
              <Field label="Installation contractor" htmlFor="fornitore">
                <Select id="fornitore" name="fornitore" defaultValue={params.fornitore ?? ""}>
                  <option value="">All</option>
                  {installation.contractors.map((contractor) => (
                    <option key={contractor.id} value={contractor.id}>
                      {contractor.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Product type" htmlFor="prodotto">
              <Select id="prodotto" name="prodotto" defaultValue={params.prodotto ?? ""}>
                <option value="">All</option>
                {installation.products.map((product) => (
                  <option key={product.code} value={product.code}>
                    {product.label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex items-end gap-2 sm:col-span-3 lg:col-span-5">
              <button type="submit" className={buttonClass("primario", "normale")}>
                Update KPIs
              </button>
              <Link href="/kpi" className={buttonClass("secondario", "normale")}>
                Clear filters
              </Link>
            </div>
          </form>
        </CardBody>
      </Card>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatItem label="Projects planned" value={kpi.plannedCount} />
        <StatItem label="Completed" value={kpi.completedCount} tone="verde" />
        <StatItem
          label="Confirmed at the first attempt"
          value={`${kpi.confirmedFirstAttemptPercent}%`}
          tone={kpi.confirmedFirstAttemptPercent >= 70 ? "verde" : "giallo"}
        />
        <StatItem
          label={`Execution confirmed at least ${data.greenLightNoticeDays} days ahead (historical)`}
          value={`${kpi.greenLightAtLeast3DaysPercent}%`}
          tone={kpi.greenLightAtLeast3DaysPercent >= 70 ? "verde" : "giallo"}
        />
        <StatItem label="Average revisions" value={kpi.averageRevisions} />
        <StatItem
          label="Average days from proposal to confirmation"
          value={kpi.averageDaysProposalToConfirmation}
        />
        <StatItem
          label="Start punctuality"
          value={`${kpi.punctualityPercent}%`}
          tone={kpi.punctualityPercent >= 80 ? "verde" : "giallo"}
        />
        <StatItem
          label="Postponements recorded"
          value={kpi.postponementCount}
          tone={kpi.postponementCount > 0 ? "giallo" : "verde"}
        />
        <StatItem
          label="Days lost"
          value={kpi.lostDays}
          tone={kpi.lostDays > 0 ? "rosso" : "verde"}
        />
        <StatItem
          label="Wasted trips"
          value={kpi.emptyTrips}
          tone={kpi.emptyTrips > 0 ? "rosso" : "verde"}
        />
        <StatItem label="Days planned" value={kpi.plannedDaysTotal} />
        <StatItem label="Days actual" value={kpi.actualDaysTotal} />
      </div>

      <section className="mb-6 space-y-4" data-testid="installed-products-kpi">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Installed Products</h2>
          <p className="mt-1 text-sm text-slate-600">
            Installed units use the installation date. Completed projects without recorded
            quantities use the project completion date. The crew filter does not apply to
            installed-product totals, because quantities are attributed to the installation
            contractor company. The product-type filter does not apply to the missing-records
            figure, because those projects have no installation records to match.
          </p>
          {installation.crewFilterIgnored ? (
            <p className="mt-1 text-sm text-slate-600">
              A crew filter is selected. Installed-product figures below ignore that crew filter.
            </p>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <StatItem label="Total Installed Units" value={installation.result.totalInstalledUnits} />
          <StatItem
            label="Installed Product Types"
            value={installation.result.installedProductTypes}
          />
          <StatItem
            label="Installation Contractors"
            value={installation.result.installationContractors}
          />
          <StatItem
            label="Projects with Recorded Installations"
            value={installation.result.projectsWithRecordedInstallations}
          />
          <StatItem
            label="Completed Projects Without Recorded Quantities"
            value={installation.result.completedProjectsWithoutRecordedQuantities}
            hint="Uses the completion date. A project with records outside this period is not counted as missing."
          />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Installed units by product type"
              description="Active installed quantities in the selected period."
            />
            <CardBody>
              <BarChart
                data={installation.result.byProduct.map((entry) => ({
                  label: entry.label,
                  value: entry.quantity,
                }))}
                emptyMessage="No installed quantities in the selected period."
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader
              title="Installed units by installation contractor"
              description="Installation company totals. Crews of the same company are combined."
            />
            <CardBody>
              <BarChart
                data={installation.result.byContractor.map((entry) => ({
                  label: entry.name,
                  value: entry.quantity,
                }))}
                emptyMessage="No installed quantities in the selected period."
              />
            </CardBody>
          </Card>
        </div>
        <Card>
          <CardHeader
            title="Contractor and product breakdown"
            description="Installed units by installation contractor and product type."
          />
          <CardBody>
            {installation.result.matrix.rows.length === 0 ? (
              <p className="text-sm text-slate-600">No installed quantities in the selected period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th className="py-2 pr-3 font-semibold">Contractor</th>
                      {installation.result.matrix.products.map((product) => (
                        <th key={product.code} className="py-2 pr-3 font-semibold">
                          {product.label}
                        </th>
                      ))}
                      <th className="py-2 font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {installation.result.matrix.rows.map((row) => (
                      <tr key={row.supplierId} className="border-b border-slate-100">
                        <td className="py-2 pr-3 font-medium text-slate-900">{row.supplierName}</td>
                        {installation.result.matrix.products.map((product) => (
                          <td key={product.code} className="py-2 pr-3">
                            {row.quantities[product.code] ?? 0}
                          </td>
                        ))}
                        <td className="py-2 font-semibold">{row.total}</td>
                      </tr>
                    ))}
                    <tr>
                      <td className="py-2 pr-3 font-semibold">Total</td>
                      {installation.result.matrix.products.map((product) => (
                        <td key={product.code} className="py-2 pr-3 font-semibold">
                          {installation.result.matrix.columnTotals[product.code] ?? 0}
                        </td>
                      ))}
                      <td className="py-2 font-semibold">{installation.result.matrix.grandTotal}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Crew saturation"
            description="Assigned days against working days in the period."
          />
          <CardBody>
            <BarChart
              unit="%"
              max={100}
              data={kpi.teamSaturation.map((team) => ({
                label: team.teamName,
                value: team.percent,
                tone:
                  team.percent > 95 ? "rosso" : team.percent >= 60 ? "verde" : "giallo",
                hint: `${team.assignedDays} days out of ${team.capacityDays} available`,
              }))}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Load by macro-area" />
          <CardBody>
            <BarChart
              data={kpi.loadByMacroArea.map((entry) => ({
                label: MACRO_AREA_LABELS[asMacroArea(entry.key)],
                value: entry.value,
              }))}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Issues by category" />
          <CardBody>
            <BarChart
              data={kpi.issuesByCategory.map((entry) => ({
                label: ISSUE_CATEGORY_LABELS[asIssueCategory(entry.key)],
                value: entry.value,
                tone: "rosso",
              }))}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Postponements by cause" />
          <CardBody>
            <BarChart
              data={kpi.postponementsByCause.map((entry) => ({
                label: ISSUE_CATEGORY_LABELS[asIssueCategory(entry.key)],
                value: entry.value,
                tone: "giallo",
              }))}
              emptyMessage="No postponement with a recorded cause."
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Activities by crew" />
          <CardBody>
            <BarChart
              data={kpi.activitiesByTeam.map((entry) => ({
                label: entry.label,
                value: entry.value,
              }))}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Activities by Planner" />
          <CardBody>
            <BarChart
              data={kpi.activitiesByPlanner.map((entry) => ({
                label: entry.label,
                value: entry.value,
              }))}
            />
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Blocked activities by responsibility"
            description="Who must act to unblock the projects."
          />
          <CardBody>
            <BarChart
              data={kpi.blockedByResponsibility.map((entry) => ({
                label: RESPONSIBILITY_LABELS[asResponsibility(entry.key)],
                value: entry.value,
                tone: "rosso",
              }))}
              emptyMessage="No blocked project in the period."
            />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
