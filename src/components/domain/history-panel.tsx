/**
 * Cronologia della commessa: revisioni, avanzamenti, problemi, commenti e
 * Green Light in un unico elenco, dal piu' recente.
 */
import { addCommentAction } from "@/app/actions/projects";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Field,
  TextArea,
} from "@/components/ui";
import type { Tone } from "@/lib/domain/enums";
import {
  ACTIVITY_UPDATE_LABELS,
  ISSUE_CATEGORY_LABELS,
  ISSUE_STATUS_LABELS,
} from "@/lib/domain/labels";
import { asActivityUpdateType, asIssueCategory, asIssueStatus } from "@/lib/domain/coerce";
import type { ProjectDetail } from "@/lib/services/project-context";
import { formatDateTime, formatRange } from "@/lib/utils/dates";

type TimelineEntry = {
  id: string;
  at: Date;
  kind: string;
  tone: Tone;
  title: string;
  detail: string | null;
  author: string | null;
};

function buildTimeline(project: ProjectDetail): TimelineEntry[] {
  const entries: TimelineEntry[] = [];

  entries.push({
    id: `create-${project.id}`,
    at: project.createdAt,
    kind: "Project",
    tone: "grigio",
    title: `Project ${project.code} created`,
    detail: project.title,
    author: project.createdBy?.fullName ?? null,
  });

  for (const revision of project.revisions) {
    entries.push({
      id: `rev-${revision.id}`,
      at: revision.createdAt,
      kind: "Planning",
      tone: revision.changeType === "CONFERMA" ? "verde" : "blu",
      title: revision.label,
      detail: [
        revision.teamLabel ? `Crew ${revision.teamLabel}` : null,
        revision.startDate && revision.endDate
          ? formatRange(revision.startDate, revision.endDate)
          : null,
        revision.durationDays ? `${revision.durationDays} days` : null,
        revision.technicians ? `${revision.technicians} technicians` : null,
        revision.motivation,
      ]
        .filter(Boolean)
        .join(" - "),
      author: revision.authorLabel,
    });
  }

  for (const update of project.updates) {
    const type = asActivityUpdateType(update.type);
    entries.push({
      id: `upd-${update.id}`,
      at: update.occurredAt,
      kind: "Progress",
      tone: type === "ATTIVITA_SOSPESA" ? "giallo" : "verde",
      title: ACTIVITY_UPDATE_LABELS[type],
      detail: [
        update.note,
        update.technicians ? `${update.technicians} technicians` : null,
        update.progressPercent != null ? `${update.progressPercent}%` : null,
      ]
        .filter(Boolean)
        .join(" - "),
      author: null,
    });
  }

  for (const issue of project.issues) {
    entries.push({
      id: `iss-${issue.id}`,
      at: issue.createdAt,
      kind: "Issue",
      tone: "rosso",
      title: `Issue: ${ISSUE_CATEGORY_LABELS[asIssueCategory(issue.category)]}`,
      detail: issue.description,
      author: null,
    });
    if (issue.resolvedAt) {
      entries.push({
        id: `iss-res-${issue.id}`,
        at: issue.resolvedAt,
        kind: "Issue",
        tone: "verde",
        title: `Issue ${ISSUE_STATUS_LABELS[asIssueStatus(issue.status)].toLowerCase()}`,
        detail: issue.resolutionNote,
        author: null,
      });
    }
  }

  if (project.greenLight && project.greenLightAt) {
    entries.push({
      id: `gl-${project.id}`,
      at: project.greenLightAt,
      kind: project.greenLightForced ? "Force Planning" : "Execution confirmed",
      tone: project.greenLightForced ? "giallo" : "verde",
      title: project.greenLightForced
        ? "Forced planning"
        : "Execution confirmed (history)",
      detail: project.greenLightReason,
      author: project.greenLightBy?.fullName ?? null,
    });
  }

  if (project.customerContacted && project.customerContactedAt) {
    entries.push({
      id: `contact-${project.id}`,
      at: project.customerContactedAt,
      kind: "Customer",
      tone: "verde",
      title: "Customer contacted",
      detail: project.agreedDate
        ? `Agreed date: ${formatDateTime(project.agreedDate)}`
        : null,
      author: project.customerContactedBy?.fullName ?? null,
    });
  }

  for (const comment of project.comments) {
    entries.push({
      id: `com-${comment.id}`,
      at: comment.createdAt,
      kind: "Comment",
      tone: "blu",
      title: comment.isEdited ? "Comment (edited)" : "Comment",
      detail: comment.body,
      author: comment.createdBy?.fullName ?? null,
    });
  }

  return entries.sort((a, b) => b.at.getTime() - a.at.getTime());
}

export function HistoryPanel({
  project,
  canComment,
}: {
  project: ProjectDetail;
  canComment: boolean;
}) {
  const timeline = buildTimeline(project);

  return (
    <div className="space-y-4">
      {canComment ? (
        <Card>
          <CardHeader
            title="Project chat"
            description="Write an operational note. It stays in the history and cannot be deleted."
          />
          <CardBody>
            <ActionForm action={addCommentAction} resetOnSuccess>
              <input type="hidden" name="projectId" value={project.id} />
              <Field label="Message" htmlFor="commentBody" required>
                <TextArea
                  id="commentBody"
                  name="body"
                  required
                  maxLength={600}
                  rows={3}
                  placeholder="e.g. the customer asks to start after 09:00."
                />
              </Field>
              <SubmitButton>Post comment</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title="Conversation and event history"
          description={`${timeline.length} entries (comments, planning, issues…).`}
        />
        <CardBody>
          {timeline.length === 0 ? (
            <EmptyState title="No events recorded" />
          ) : (
            <ol className="space-y-3">
              {timeline.map((entry) => (
                <li key={entry.id} className="flex gap-3">
                  <div className="pt-1">
                    <Badge tone={entry.tone}>{entry.kind}</Badge>
                  </div>
                  <div className="min-w-0 flex-1 border-b border-slate-100 pb-3">
                    <p className="font-semibold text-slate-900">{entry.title}</p>
                    {entry.detail ? (
                      <p className="text-sm text-slate-700">{entry.detail}</p>
                    ) : null}
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDateTime(entry.at)}
                      {entry.author ? ` - ${entry.author}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
