import { Card, CardBody, CardHeader, ProgressBar } from "@/components/ui";
import type { InstallationOverview } from "@/lib/domain/installation-overview";

function quantityLabel(value: number | null): string {
  return value == null ? "Not recorded" : String(value);
}

function ProgressCell({
  percent,
  overInstalled,
}: {
  percent: number | null;
  overInstalled: boolean;
}) {
  if (percent == null) return <span>—</span>;
  return (
    <div className="min-w-28">
      <ProgressBar
        label={overInstalled ? "Progress above plan" : "Progress"}
        value={percent}
        tone={overInstalled ? "giallo" : "verde"}
      />
    </div>
  );
}

export function InstalledProductsOverview({
  overview,
  canManage = false,
  canRecord = false,
}: {
  overview: InstallationOverview;
  canManage?: boolean;
  canRecord?: boolean;
}) {
  if (overview.rows.length === 0) {
    return (
      <div data-testid="installed-products-overview">
        <Card>
          <CardHeader
            title="Products installation overview"
            description="Planned and recorded installation quantities for this project."
          />
          <CardBody>
            <p className="text-sm text-slate-600">No planned or recorded products on this project.</p>
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div data-testid="installed-products-overview">
      <Card>
        <CardHeader
          title="Products installation overview"
          description="Planned, installed and remaining quantities for this project."
        />
        <CardBody className="space-y-4">
          {overview.completedWithoutRecords ? (
            <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
              Completed — installed quantities not recorded.
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-sm font-medium text-slate-600">Planned units</p>
              <p className="text-2xl font-bold text-slate-900">{overview.plannedUnits}</p>
            </div>
            <div>
              <p className="text-sm font-medium text-slate-600">Installed units</p>
              <p className="text-2xl font-bold text-slate-900">
                {overview.recordedUnits == null ? "Not recorded" : overview.recordedUnits}
              </p>
            </div>
            <div>
              <p className="text-sm font-medium text-slate-600">Remaining units</p>
              <p className="text-2xl font-bold text-slate-900">
                {overview.remainingUnits == null ? "Not recorded" : overview.remainingUnits}
              </p>
            </div>
            <div>
              <p className="text-sm font-medium text-slate-600">Progress</p>
              <p className="text-2xl font-bold text-slate-900">
                {overview.progressPercent == null ? "—" : `${overview.progressPercent}%`}
              </p>
            </div>
          </div>
          {overview.progressPercent != null ? (
            <ProgressBar
              label={
                overview.overInstalled
                  ? "Installation progress (recorded units exceed the plan)"
                  : "Installation progress"
              }
              value={overview.progressPercent}
              tone={overview.overInstalled ? "giallo" : "verde"}
            />
          ) : null}
          {overview.excessUnits > 0 ? (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
              Installed units exceed the plan by {overview.excessUnits}.
            </p>
          ) : null}
          {canManage || canRecord ? (
            <div className="flex flex-wrap gap-2" data-testid="installation-overview-actions">
              {canManage && overview.hasAnyRecord ? (
                <a
                  href="#installation-quantity-panel"
                  className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                >
                  Edit quantities
                </a>
              ) : null}
              {canRecord ? (
                <a
                  href="#record-installed-quantities"
                  className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                >
                  Record installed quantities
                </a>
              ) : null}
              <a
                href="#installation-quantity-history"
                className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
              >
                History
              </a>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <a
                href="#installation-quantity-history"
                className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
              >
                History
              </a>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-2 pr-3 font-semibold">Product</th>
                  <th className="py-2 pr-3 font-semibold">Planned</th>
                  <th className="py-2 pr-3 font-semibold">Installed</th>
                  <th className="py-2 pr-3 font-semibold">Remaining</th>
                  <th className="py-2 pr-3 font-semibold">Progress</th>
                  <th className="py-2 font-semibold">Contractor</th>
                </tr>
              </thead>
              <tbody>
                {overview.rows.map((row) => (
                  <tr key={row.code} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-medium text-slate-900">{row.label}</td>
                    <td className="py-2 pr-3">{row.planned ?? "—"}</td>
                    <td className="py-2 pr-3">{quantityLabel(row.installed)}</td>
                    <td className="py-2 pr-3">
                      {row.remaining == null ? "Not recorded" : row.remaining}
                      {row.excess > 0 ? ` · ${row.excess} above plan` : ""}
                    </td>
                    <td className="py-2 pr-3">
                      <ProgressCell percent={row.progressPercent} overInstalled={row.excess > 0} />
                    </td>
                    <td className="py-2">
                      {row.contractors.length > 0 ? row.contractors.join(", ") : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
