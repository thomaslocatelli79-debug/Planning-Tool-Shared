import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { can, projectScopeFilter } from "@/lib/domain/permissions";
import { updateIssueAction } from "@/app/actions/issues";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  Badge,
  Breadcrumb,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Field,
  PageHeader,
  Select,
  StatItem,
  TextInput,
  buttonClass,
} from "@/components/ui";
import { DEFAULT_PROBLEM_RESOLUTIONS } from "@/lib/domain/problem-resolution";
import {
  ISSUE_CATEGORIES,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
} from "@/lib/domain/enums";
import {
  ISSUE_CATEGORY_LABELS,
  ISSUE_SEVERITY_LABELS,
  ISSUE_SEVERITY_TONES,
  ISSUE_STATUS_LABELS,
  ISSUE_STATUS_TONES,
  RESPONSIBILITY_LABELS,
} from "@/lib/domain/labels";
import {
  asIssueCategory,
  asIssueSeverity,
  asIssueStatus,
  asResponsibility,
} from "@/lib/domain/coerce";
import { formatDateTime, formatDay, toDateInputValue } from "@/lib/utils/dates";

export const metadata = { title: "Issues" };

type SearchParams = {
  stato?: string;
  categoria?: string;
  gravita?: string;
};

export default async function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePermission("commesse.visualizza");
  const params = await searchParams;
  const canManage = can(user.role, "problemi.gestisci");

  const scope = projectScopeFilter({
    id: user.id,
    role: user.role,
    supplierId: user.supplierId,
  });

  const where = {
    deletedAt: null,
    ...(params.stato ? { status: params.stato } : {}),
    ...(params.categoria ? { category: params.categoria } : {}),
    ...(params.gravita ? { severity: params.gravita } : {}),
    project: {
      deletedAt: null,
      ...(scope.supplierId ? { supplierId: scope.supplierId } : {}),
    },
  };

  const [issues, openCount, criticalCount, planningCount] = await Promise.all([
    prisma.issue.findMany({
      where,
      include: {
        project: { select: { id: true, code: true, customerName: true, city: true } },
        team: { select: { code: true, name: true } },
        createdBy: { select: { fullName: true } },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 150,
    }),
    prisma.issue.count({
      where: {
        deletedAt: null,
        status: { in: ["APERTO", "IN_GESTIONE"] },
        project: {
          deletedAt: null,
          ...(scope.supplierId ? { supplierId: scope.supplierId } : {}),
        },
      },
    }),
    prisma.issue.count({
      where: {
        deletedAt: null,
        severity: "CRITICA",
        status: { in: ["APERTO", "IN_GESTIONE"] },
        project: {
          deletedAt: null,
          ...(scope.supplierId ? { supplierId: scope.supplierId } : {}),
        },
      },
    }),
    prisma.issue.count({
      where: {
        deletedAt: null,
        impactsPlanning: true,
        status: { in: ["APERTO", "IN_GESTIONE"] },
        project: {
          deletedAt: null,
          ...(scope.supplierId ? { supplierId: scope.supplierId } : {}),
        },
      },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Issues"
        description="Report an issue from the project sheet: they are managed together here."
        breadcrumb={
          <Breadcrumb
            items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Issues" }]}
          />
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatItem label="Open issues" value={openCount} tone={openCount > 0 ? "rosso" : "verde"} />
        <StatItem label="Critical" value={criticalCount} tone={criticalCount > 0 ? "rosso" : "verde"} />
        <StatItem
          label="With a planning impact"
          value={planningCount}
          tone={planningCount > 0 ? "giallo" : "verde"}
        />
      </div>

      <Card className="mb-4">
        <CardBody>
          <form method="get" action="/problemi" className="grid gap-3 sm:grid-cols-4">
            <Field label="Status" htmlFor="stato">
              <Select id="stato" name="stato" defaultValue={params.stato ?? ""}>
                <option value="">All</option>
                {ISSUE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {ISSUE_STATUS_LABELS[status]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Category" htmlFor="categoria">
              <Select id="categoria" name="categoria" defaultValue={params.categoria ?? ""}>
                <option value="">All</option>
                {ISSUE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {ISSUE_CATEGORY_LABELS[category]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Severity" htmlFor="gravita">
              <Select id="gravita" name="gravita" defaultValue={params.gravita ?? ""}>
                <option value="">All</option>
                {ISSUE_SEVERITIES.map((severity) => (
                  <option key={severity} value={severity}>
                    {ISSUE_SEVERITY_LABELS[severity]}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex items-end gap-2">
              <button type="submit" className={buttonClass("primario", "normale")}>
                Filter
              </button>
              <Link href="/problemi" className={buttonClass("secondario", "normale")}>
                Clear
              </Link>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Issue list" description={`${issues.length} results.`} />
        <CardBody>
          {issues.length === 0 ? (
            <EmptyState title="No issues found" />
          ) : (
            <ul className="space-y-3">
              {issues.map((issue) => {
                const category = asIssueCategory(issue.category);
                const severity = asIssueSeverity(issue.severity);
                const status = asIssueStatus(issue.status);
                const responsibility = asResponsibility(issue.responsibility);
                const isOpen = status === "APERTO" || status === "IN_GESTIONE";

                return (
                  <li
                    key={issue.id}
                    className="rounded-xl border border-slate-200 bg-white p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          {ISSUE_CATEGORY_LABELS[category]} -{" "}
                          <Link
                            href={`/commesse/${issue.project.id}?sezione=problemi`}
                            className="text-brand-700 underline"
                          >
                            {issue.project.code}
                          </Link>
                        </p>
                        <p className="text-sm text-slate-700">
                          {issue.project.customerName} - {issue.project.city}
                          {issue.team ? ` - crew ${issue.team.code}` : ""}
                        </p>
                        <p className="mt-1 text-sm text-slate-800">{issue.description}</p>
                        <p className="mt-1 text-xs text-slate-600">
                          Owned by {RESPONSIBILITY_LABELS[responsibility]}
                          {issue.ownerName ? ` (${issue.ownerName})` : ""}
                          {issue.dueDate ? ` - by ${formatDay(issue.dueDate)}` : ""}
                          {" - "}
                          {formatDateTime(issue.occurredAt)}
                          {issue.createdBy ? ` - ${issue.createdBy.fullName}` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone={ISSUE_SEVERITY_TONES[severity]}>
                          {ISSUE_SEVERITY_LABELS[severity]}
                        </Badge>
                        <Badge tone={ISSUE_STATUS_TONES[status]}>
                          {ISSUE_STATUS_LABELS[status]}
                        </Badge>
                        {issue.impactsPlanning ? (
                          <Badge tone="rosso">Affects planning</Badge>
                        ) : null}
                      </div>
                    </div>

                    {canManage && isOpen ? (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-sm font-semibold text-brand-700">
                          Update the issue
                        </summary>
                        <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                          <ActionForm action={updateIssueAction}>
                            <input type="hidden" name="issueId" value={issue.id} />
                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                              <Field label="Status" htmlFor={`status-${issue.id}`} required>
                                <Select
                                  id={`status-${issue.id}`}
                                  name="status"
                                  defaultValue={status}
                                >
                                  {ISSUE_STATUSES.map((value) => (
                                    <option key={value} value={value}>
                                      {ISSUE_STATUS_LABELS[value]}
                                    </option>
                                  ))}
                                </Select>
                              </Field>
                              <Field label="Owner" htmlFor={`owner-${issue.id}`}>
                                <TextInput
                                  id={`owner-${issue.id}`}
                                  name="ownerName"
                                  defaultValue={issue.ownerName ?? ""}
                                  maxLength={90}
                                />
                              </Field>
                              <Field label="Due date" htmlFor={`due-${issue.id}`}>
                                <TextInput
                                  id={`due-${issue.id}`}
                                  name="dueDate"
                                  type="date"
                                  defaultValue={toDateInputValue(issue.dueDate)}
                                />
                              </Field>
                              <Field label="How was it resolved?" htmlFor={`rescat-${issue.id}`}>
                                <Select
                                  id={`rescat-${issue.id}`}
                                  name="resolutionCategory"
                                  defaultValue=""
                                >
                                  <option value="">Select…</option>
                                  {DEFAULT_PROBLEM_RESOLUTIONS.map((r) => (
                                    <option key={r.code} value={r.code}>
                                      {r.label}
                                    </option>
                                  ))}
                                </Select>
                              </Field>
                              <Field label="Note (optional)" htmlFor={`note-${issue.id}`}>
                                <TextInput
                                  id={`note-${issue.id}`}
                                  name="resolutionNote"
                                  defaultValue={issue.resolutionNote ?? ""}
                                  maxLength={300}
                                />
                              </Field>
                            </div>
                            <SubmitButton>Save</SubmitButton>
                          </ActionForm>
                        </div>
                      </details>
                    ) : null}

                    {issue.resolutionNote && !isOpen ? (
                      <p className="mt-1 text-sm font-medium text-emerald-800">
                        Outcome: {issue.resolutionNote}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>
    </>
  );
}
