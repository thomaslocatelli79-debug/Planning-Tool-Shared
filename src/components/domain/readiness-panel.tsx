/**
 * Checklist di readiness operativa: stato semaforico, responsabile, scadenza
 * e pulsanti rapidi. Il dettaglio completo si apre solo se serve.
 */
import { Lock } from "lucide-react";
import {
  quickReadinessAction,
  updateReadinessItemAction,
} from "@/app/actions/readiness";
import type { ProjectDetail } from "@/lib/services/project-context";
import type { ReadinessSummary } from "@/lib/domain/readiness";
import { isRestrictedReadinessCode, READINESS_TEMPLATE } from "@/lib/domain/readiness";
import { RESPONSIBILITIES } from "@/lib/domain/enums";
import {
  READINESS_STATE_LABELS,
  READINESS_STATE_TONES,
  RESPONSIBILITY_LABELS,
} from "@/lib/domain/labels";
import { asReadinessState, asResponsibility } from "@/lib/domain/coerce";
import type { Role } from "@/lib/domain/enums";
import { canSetReadinessState } from "@/lib/domain/readiness";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  Field,
  ProgressBar,
  Select,
  TextArea,
  TextInput,
} from "@/components/ui";
import { ActionForm, QuickActionForm, SubmitButton } from "@/components/ui/action-form";
import { ReadinessOverallBadge } from "@/components/domain/status-badges";
import { readinessTone } from "@/components/ui/tone";
import { formatDay, toDateInputValue } from "@/lib/utils/dates";

const HINTS = new Map(READINESS_TEMPLATE.map((item) => [item.code, item.hint]));

export function ReadinessPanel({
  project,
  summary,
  role,
  canEdit,
}: {
  project: ProjectDetail;
  summary: ReadinessSummary;
  role: Role;
  canEdit: boolean;
}) {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="Readiness status"
          description="The percentage counts only the applicable items."
          action={<ReadinessOverallBadge overall={summary.overall} />}
        />
        <CardBody className="space-y-3">
          <ProgressBar
            label={`${summary.greenCount} items ready out of ${summary.applicableCount} applicable`}
            value={summary.percent}
            tone={readinessTone(summary.percent, summary.blockingOpenCount)}
          />
          <div className="flex flex-wrap gap-2">
            <Badge tone={summary.blockingOpenCount > 0 ? "rosso" : "verde"}>
              {summary.blockingOpenCount} open blocks
            </Badge>
            <Badge tone={summary.customerContacted ? "verde" : "giallo"}>
              {summary.customerContacted ? "Customer contacted" : "Customer still to contact"}
            </Badge>
            <Badge tone={summary.dateAgreed ? "verde" : "giallo"}>
              {summary.dateAgreed ? "Date agreed" : "Date still to agree"}
            </Badge>
          </div>
        </CardBody>
      </Card>

      <ul className="space-y-2">
        {project.readiness.map((item) => {
          const state = asReadinessState(item.state);
          const responsibility = asResponsibility(item.responsibility);
          const restricted = isRestrictedReadinessCode(item.code);
          const editable = canEdit && canSetReadinessState(role, item.code, "VERDE");

          return (
            <li
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-semibold text-slate-900">
                    <span className="text-xs font-bold text-slate-400">
                      {String(item.sortOrder).padStart(2, "0")}
                    </span>
                    {item.label}
                    {restricted ? (
                      <span
                        title="Voce a cura dell'Azienda"
                        className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600"
                      >
                        <Lock className="size-3" aria-hidden="true" />
                        Azienda
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {HINTS.get(item.code) ?? ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={READINESS_STATE_TONES[state]}>
                    {READINESS_STATE_LABELS[state]}
                  </Badge>
                  {item.isBlocking ? <Badge tone="rosso">Bloccante</Badge> : null}
                  <Badge tone="grigio">{RESPONSIBILITY_LABELS[responsibility]}</Badge>
                </div>
              </div>

              {(item.ownerName || item.dueDate || item.note) ? (
                <p className="mt-2 text-sm text-slate-700">
                  {item.ownerName ? `Contact: ${item.ownerName}. ` : ""}
                  {item.dueDate ? `Due ${formatDay(item.dueDate)}. ` : ""}
                  {item.note ?? ""}
                </p>
              ) : null}

              {editable ? (
                <>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <QuickActionForm
                      action={quickReadinessAction}
                      hidden={{ projectId: project.id, itemId: item.id, state: "VERDE" }}
                      variant="successo"
                    >
                      Confirm ready
                    </QuickActionForm>
                    <QuickActionForm
                      action={quickReadinessAction}
                      hidden={{ projectId: project.id, itemId: item.id, state: "GIALLO" }}
                    >
                      To be checked
                    </QuickActionForm>
                    <QuickActionForm
                      action={quickReadinessAction}
                      hidden={{ projectId: project.id, itemId: item.id, state: "ROSSO" }}
                      variant="pericolo"
                    >
                      Report a block
                    </QuickActionForm>
                    <QuickActionForm
                      action={quickReadinessAction}
                      hidden={{ projectId: project.id, itemId: item.id, state: "GRIGIO" }}
                      variant="neutro"
                    >
                      Not applicable
                    </QuickActionForm>
                  </div>

                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-semibold text-brand-700">
                      Details: owner, due date, note
                    </summary>
                    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <ActionForm action={updateReadinessItemAction}>
                        <input type="hidden" name="projectId" value={project.id} />
                        <input type="hidden" name="itemId" value={item.id} />
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Status" htmlFor={`state-${item.id}`} required>
                            <Select
                              id={`state-${item.id}`}
                              name="state"
                              defaultValue={state}
                            >
                              {(["VERDE", "GIALLO", "ROSSO", "GRIGIO"] as const).map(
                                (value) => (
                                  <option key={value} value={value}>
                                    {READINESS_STATE_LABELS[value]}
                                  </option>
                                ),
                              )}
                            </Select>
                          </Field>

                          <Field
                            label="Responsibility"
                            htmlFor={`responsibility-${item.id}`}
                          >
                            <Select
                              id={`responsibility-${item.id}`}
                              name="responsibility"
                              defaultValue={responsibility}
                            >
                              {RESPONSIBILITIES.map((value) => (
                                <option key={value} value={value}>
                                  {RESPONSIBILITY_LABELS[value]}
                                </option>
                              ))}
                            </Select>
                          </Field>

                          <Field label="Contact" htmlFor={`ownerName-${item.id}`}>
                            <TextInput
                              id={`ownerName-${item.id}`}
                              name="ownerName"
                              defaultValue={item.ownerName ?? ""}
                              maxLength={90}
                            />
                          </Field>

                          <Field label="Due by" htmlFor={`dueDate-${item.id}`}>
                            <TextInput
                              id={`dueDate-${item.id}`}
                              name="dueDate"
                              type="date"
                              defaultValue={toDateInputValue(item.dueDate)}
                            />
                          </Field>

                          <Field
                            label="Short note"
                            htmlFor={`note-${item.id}`}
                            className="sm:col-span-2"
                            hint="Maximum 150 characters."
                          >
                            <TextArea
                              id={`note-${item.id}`}
                              name="note"
                              defaultValue={item.note ?? ""}
                              maxLength={150}
                              rows={2}
                            />
                          </Field>
                        </div>
                        <SubmitButton>Save item</SubmitButton>
                      </ActionForm>
                    </div>
                  </details>
                </>
              ) : (
                <p className="mt-2 text-xs font-medium text-slate-500">
                  {restricted
                    ? "Questa voce puo' essere aggiornata solo dall'Azienda."
                    : "You do not have permission to change readiness."}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
