/**
 * Problemi e imprevisti della commessa.
 * La segnalazione richiede tre campi: categoria, gravita' e descrizione.
 */
import { AlertOctagon } from "lucide-react";
import { createIssueAction, updateIssueAction } from "@/app/actions/issues";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  CheckboxField,
  EmptyState,
  Field,
  Select,
  TextArea,
  TextInput,
} from "@/components/ui";
import {
  ISSUE_CATEGORIES,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  RESPONSIBILITIES,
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
import { DEFAULT_PROBLEM_RESOLUTIONS } from "@/lib/domain/problem-resolution";
import { formatDateTime, formatDay, toDateInputValue } from "@/lib/utils/dates";

export type IssueRow = {
  id: string;
  category: string;
  severity: string;
  status: string;
  description: string;
  occurredAt: Date;
  responsibility: string;
  ownerName: string | null;
  requiredAction: string | null;
  dueDate: Date | null;
  impactsPlanning: boolean;
  proposedNewDate: Date | null;
  resolutionNote: string | null;
  teamLabel: string | null;
  authorLabel: string | null;
};

export function IssuesPanel({
  projectId,
  issues,
  teams,
  canCreate,
  canManage,
}: {
  projectId: string;
  issues: IssueRow[];
  teams: Array<{ id: string; code: string; name: string }>;
  canCreate: boolean;
  canManage: boolean;
}) {
  const open = issues.filter(
    (issue) => issue.status === "APERTO" || issue.status === "IN_GESTIONE",
  );

  return (
    <div className="space-y-4">
      {canCreate ? (
        <Card>
          <CardHeader
            title="Report an issue"
            description="Single register for KPIs: category, impact, resolution. A preplanning date change is neither a Return Visit nor a Snag."
            icon={<AlertOctagon className="size-5 text-rose-600" aria-hidden="true" />}
          />
          <CardBody>
            <ActionForm action={createIssueAction} resetOnSuccess>
              <input type="hidden" name="projectId" value={projectId} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Category" htmlFor="issueCategory" required>
                  <Select id="issueCategory" name="category" defaultValue="ALTRO">
                    {ISSUE_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {ISSUE_CATEGORY_LABELS[category]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Severity" htmlFor="issueSeverity" required>
                  <Select id="issueSeverity" name="severity" defaultValue="MEDIA">
                    {ISSUE_SEVERITIES.map((severity) => (
                      <option key={severity} value={severity}>
                        {ISSUE_SEVERITY_LABELS[severity]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field
                  label="What happened"
                  htmlFor="issueDescription"
                  required
                  className="sm:col-span-2"
                >
                  <TextArea
                    id="issueDescription"
                    name="description"
                    required
                    maxLength={600}
                    rows={3}
                    placeholder="Describe the issue in a few lines."
                  />
                </Field>
              </div>

              <CheckboxField
                name="impactsPlanning"
                label="The issue affects planning"
                hint="When selected, planning is marked at risk and the Planner and Operations Manager are notified."
              />

              <details>
                <summary className="cursor-pointer text-sm font-semibold text-brand-700">
                  Additional details (optional)
                </summary>
                <div className="mt-3 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
                  <Field label="Crew involved" htmlFor="issueTeam">
                    <Select id="issueTeam" name="teamId" defaultValue="">
                      <option value="">None</option>
                      {teams.map((team) => (
                        <option key={team.id} value={team.id}>
                          {team.code} - {team.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Who must resolve it" htmlFor="issueResponsibility">
                    <Select
                      id="issueResponsibility"
                      name="responsibility"
                      defaultValue="AZIENDA"
                    >
                      {RESPONSIBILITIES.map((value) => (
                        <option key={value} value={value}>
                          {RESPONSIBILITY_LABELS[value]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Owner name" htmlFor="issueOwnerName">
                    <TextInput id="issueOwnerName" name="ownerName" maxLength={90} />
                  </Field>
                  <Field label="Required action" htmlFor="issueRequiredAction">
                    <TextInput
                      id="issueRequiredAction"
                      name="requiredAction"
                      maxLength={300}
                    />
                  </Field>
                  <Field label="Event date" htmlFor="issueOccurredAt">
                    <TextInput
                      id="issueOccurredAt"
                      name="occurredAt"
                      type="date"
                      defaultValue={toDateInputValue(new Date())}
                    />
                  </Field>
                  <Field label="Due date" htmlFor="issueDueDate">
                    <TextInput id="issueDueDate" name="dueDate" type="date" />
                  </Field>
                  <Field label="Proposed new date" htmlFor="issueProposedNewDate">
                    <TextInput
                      id="issueProposedNewDate"
                      name="proposedNewDate"
                      type="date"
                    />
                  </Field>
                </div>
              </details>

              <SubmitButton variant="pericolo" size="grande">
                Report issue
              </SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title="Recorded issues"
          description={
            open.length > 0
              ? `${open.length} issues still to close.`
              : "No open issues."
          }
        />
        <CardBody>
          {issues.length === 0 ? (
            <EmptyState
              title="No issues reported"
              description="When something goes wrong, report it straight away: it stays in the history."
            />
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
                    className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          {ISSUE_CATEGORY_LABELS[category]}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDateTime(issue.occurredAt)}
                          {issue.authorLabel ? ` - reported by ${issue.authorLabel}` : ""}
                          {issue.teamLabel ? ` - crew ${issue.teamLabel}` : ""}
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

                    <p className="mt-2 text-sm text-slate-800">{issue.description}</p>

                    <p className="mt-1 text-xs text-slate-600">
                      Owned by {RESPONSIBILITY_LABELS[responsibility]}
                      {issue.ownerName ? ` (${issue.ownerName})` : ""}
                      {issue.requiredAction ? ` - action: ${issue.requiredAction}` : ""}
                      {issue.dueDate ? ` - by ${formatDay(issue.dueDate)}` : ""}
                      {issue.proposedNewDate
                        ? ` - proposed new date: ${formatDay(issue.proposedNewDate)}`
                        : ""}
                    </p>

                    {issue.resolutionNote ? (
                      <p className="mt-1 text-sm font-medium text-emerald-800">
                        Outcome: {issue.resolutionNote}
                      </p>
                    ) : null}

                    {canManage && isOpen ? (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-sm font-semibold text-brand-700">
                          Update the issue
                        </summary>
                        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                          <ActionForm action={updateIssueAction}>
                            <input type="hidden" name="issueId" value={issue.id} />
                            <div className="grid gap-3 sm:grid-cols-2">
                              <Field
                                label="New status"
                                htmlFor={`issueStatus-${issue.id}`}
                                required
                              >
                                <Select
                                  id={`issueStatus-${issue.id}`}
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
                              <Field
                                label="Owner"
                                htmlFor={`issueOwner-${issue.id}`}
                              >
                                <TextInput
                                  id={`issueOwner-${issue.id}`}
                                  name="ownerName"
                                  defaultValue={issue.ownerName ?? ""}
                                  maxLength={90}
                                />
                              </Field>
                              <Field label="Due date" htmlFor={`issueDue-${issue.id}`}>
                                <TextInput
                                  id={`issueDue-${issue.id}`}
                                  name="dueDate"
                                  type="date"
                                  defaultValue={toDateInputValue(issue.dueDate)}
                                />
                              </Field>
                              <Field
                                label="How was it resolved?"
                                htmlFor={`issueResolutionCat-${issue.id}`}
                              >
                                <Select
                                  id={`issueResolutionCat-${issue.id}`}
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
                              <Field
                                label="Note (optional)"
                                htmlFor={`issueResolution-${issue.id}`}
                              >
                                <TextInput
                                  id={`issueResolution-${issue.id}`}
                                  name="resolutionNote"
                                  defaultValue={issue.resolutionNote ?? ""}
                                  maxLength={300}
                                />
                              </Field>
                            </div>
                            <SubmitButton>Save update</SubmitButton>
                          </ActionForm>
                        </div>
                      </details>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
