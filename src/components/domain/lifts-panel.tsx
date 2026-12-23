/**
 * Mezzi di sollevamento: chi li porta, quando e con quale stato.
 * "MEZZO A CARICO DI ..." resta sempre in evidenza.
 */
import { Truck } from "lucide-react";
import { removeLiftAction, saveLiftAction } from "@/app/actions/readiness";
import { ActionForm, QuickActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  CheckboxField,
  EmptyState,
  Field,
  Panel,
  Select,
  TextArea,
  TextInput,
} from "@/components/ui";
import { LIFT_STATUSES, LIFT_TYPES, RESPONSIBILITIES } from "@/lib/domain/enums";
import {
  LIFT_STATUS_LABELS,
  LIFT_STATUS_TONES,
  LIFT_TYPE_LABELS,
  RESPONSIBILITY_LABELS,
} from "@/lib/domain/labels";
import { asLiftStatus, asLiftType, asResponsibility } from "@/lib/domain/coerce";
import { unresolvedBlockingLifts } from "@/lib/domain/greenlight";
import type { ProjectDetail } from "@/lib/services/project-context";
import { toLiftInputs } from "@/lib/services/project-context";
import { formatDateTime, toDateInputValue } from "@/lib/utils/dates";

function LiftFields({
  projectId,
  lift,
}: {
  projectId: string;
  lift?: ProjectDetail["lifts"][number];
}) {
  const suffix = lift?.id ?? "nuovo";
  return (
    <>
      <input type="hidden" name="projectId" value={projectId} />
      {lift ? <input type="hidden" name="liftId" value={lift.id} /> : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Type" htmlFor={`type-${suffix}`} required>
          <Select id={`type-${suffix}`} name="type" defaultValue={lift?.type ?? "PLE"}>
            {LIFT_TYPES.map((type) => (
              <option key={type} value={type}>
                {LIFT_TYPE_LABELS[type]}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Responsibility" htmlFor={`responsibility-${suffix}`} required>
          <Select
            id={`responsibility-${suffix}`}
            name="responsibility"
            defaultValue={lift?.responsibility ?? "AZIENDA"}
          >
            {RESPONSIBILITIES.map((value) => (
              <option key={value} value={value}>
                {RESPONSIBILITY_LABELS[value]}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Status" htmlFor={`status-${suffix}`} required>
          <Select
            id={`status-${suffix}`}
            name="status"
            defaultValue={lift?.status ?? "DA_DEFINIRE"}
          >
            {LIFT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {LIFT_STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Quantity" htmlFor={`quantity-${suffix}`} required>
            <TextInput
              id={`quantity-${suffix}`}
              name="quantity"
              type="number"
              min={1}
              defaultValue={lift?.quantity ?? 1}
            />
          </Field>
          <Field label="Capacity" htmlFor={`capacity-${suffix}`}>
            <TextInput
              id={`capacity-${suffix}`}
              name="capacity"
              defaultValue={lift?.capacity ?? ""}
              maxLength={60}
              placeholder="For example: 2,500 kg"
            />
          </Field>
        </div>

        <Field label="Required height" htmlFor={`heightRequired-${suffix}`}>
          <TextInput
            id={`heightRequired-${suffix}`}
            name="heightRequired"
            defaultValue={lift?.heightRequired ?? ""}
            maxLength={60}
            placeholder="For example: 12 m"
          />
        </Field>

        <Field label="Supplier or hire company" htmlFor={`providerName-${suffix}`}>
          <TextInput
            id={`providerName-${suffix}`}
            name="providerName"
            defaultValue={lift?.providerName ?? ""}
            maxLength={120}
          />
        </Field>

        <Field label="Planned date" htmlFor={`scheduledAt-${suffix}`}>
          <TextInput
            id={`scheduledAt-${suffix}`}
            name="scheduledAt"
            type="date"
            defaultValue={toDateInputValue(lift?.scheduledAt ?? null)}
          />
        </Field>

        <Field label="Confirmation number" htmlFor={`confirmationNumber-${suffix}`}>
          <TextInput
            id={`confirmationNumber-${suffix}`}
            name="confirmationNumber"
            defaultValue={lift?.confirmationNumber ?? ""}
            maxLength={60}
          />
        </Field>

        <Field label="Contact" htmlFor={`contactName-${suffix}`}>
          <TextInput
            id={`contactName-${suffix}`}
            name="contactName"
            defaultValue={lift?.contactName ?? ""}
            maxLength={90}
          />
        </Field>

        <Field label="Phone" htmlFor={`contactPhone-${suffix}`}>
          <TextInput
            id={`contactPhone-${suffix}`}
            name="contactPhone"
            type="tel"
            defaultValue={lift?.contactPhone ?? ""}
            maxLength={40}
          />
        </Field>

        <Field label="Notes" htmlFor={`notes-${suffix}`} className="sm:col-span-2">
          <TextArea
            id={`notes-${suffix}`}
            name="notes"
            defaultValue={lift?.notes ?? ""}
            maxLength={150}
            rows={2}
          />
        </Field>

        <div className="space-y-2 sm:col-span-2 lg:col-span-1">
          <CheckboxField
            name="required"
            id={`required-${suffix}`}
            label="Equipment required"
            defaultChecked={lift?.required ?? true}
          />
          <CheckboxField
            name="isBlocking"
            id={`isBlocking-${suffix}`}
            label="Blocking criticality"
            hint="When on, the project is not ready without confirmation."
            defaultChecked={lift?.isBlocking ?? true}
          />
        </div>
      </div>
    </>
  );
}

export function LiftsPanel({
  project,
  canEdit,
}: {
  project: ProjectDetail;
  canEdit: boolean;
}) {
  const lifts = project.lifts;
  const required = lifts.filter((lift) => lift.required);
  const unresolved = unresolvedBlockingLifts(toLiftInputs(lifts));

  const responsibilities = [
    ...new Set(required.map((lift) => asResponsibility(lift.responsibility))),
  ];

  return (
    <div className="space-y-4">
      {required.length > 0 ? (
        <Panel
          tone={unresolved.length > 0 ? "rosso" : "verde"}
          title={`LIFTING EQUIPMENT RESPONSIBILITY: ${responsibilities
            .map((value) => RESPONSIBILITY_LABELS[value].toUpperCase())
            .join(" / ")}`}
          icon={<Truck className="size-5" aria-hidden="true" />}
        >
          {unresolved.length > 0
            ? `${unresolved.length} required lifting item(s) are not confirmed yet: planning is not ready.`
            : "All required lifting equipment is confirmed or on site."}
        </Panel>
      ) : (
        <Panel tone="grigio" title="No lifting equipment required">
          If equipment is needed, add it below and say who is responsible.
        </Panel>
      )}

      {lifts.length === 0 ? (
        <EmptyState
          title="No lifting equipment recorded"
          description="Add MEWPs, forklifts, mobile cranes, or other equipment needed for the work."
        />
      ) : (
        <ul className="space-y-3">
          {lifts.map((lift) => {
            const status = asLiftStatus(lift.status);
            const type = asLiftType(lift.type);
            const responsibility = asResponsibility(lift.responsibility);
            return (
              <li key={lift.id}>
                <Card>
                  <CardHeader
                    title={`${LIFT_TYPE_LABELS[type]} x${lift.quantity}`}
                    description={[
                      lift.capacity ? `Capacity ${lift.capacity}` : null,
                      lift.heightRequired ? `Height ${lift.heightRequired}` : null,
                      lift.providerName ? `Supplier ${lift.providerName}` : null,
                      lift.scheduledAt
                        ? `Planned ${formatDateTime(lift.scheduledAt)}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" - ")}
                    action={
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone={LIFT_STATUS_TONES[status]}>
                          {LIFT_STATUS_LABELS[status]}
                        </Badge>
                        <Badge tone="grigio">
                          Responsibility: {RESPONSIBILITY_LABELS[responsibility]}
                        </Badge>
                        {lift.required && lift.isBlocking ? (
                          <Badge tone="rosso">Blocking</Badge>
                        ) : null}
                      </div>
                    }
                  />
                  <CardBody className="space-y-2">
                    {lift.contactName || lift.contactPhone ? (
                      <p className="text-sm text-slate-700">
                        Contact: {lift.contactName ?? "-"}
                        {lift.contactPhone ? ` - ${lift.contactPhone}` : ""}
                        {lift.confirmationNumber
                          ? ` - confirmation no. ${lift.confirmationNumber}`
                          : ""}
                      </p>
                    ) : null}
                    {lift.notes ? (
                      <p className="text-sm text-slate-700">{lift.notes}</p>
                    ) : null}

                    {canEdit ? (
                      <div className="flex flex-wrap items-start gap-3">
                        <details className="min-w-0 flex-1">
                          <summary className="cursor-pointer text-sm font-semibold text-brand-700">
                            Edit equipment
                          </summary>
                          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                            <ActionForm action={saveLiftAction}>
                              <LiftFields projectId={project.id} lift={lift} />
                              <SubmitButton>Save equipment</SubmitButton>
                            </ActionForm>
                          </div>
                        </details>
                        <QuickActionForm
                          action={removeLiftAction}
                          hidden={{ projectId: project.id, liftId: lift.id }}
                          variant="pericolo"
                          confirmMessage="Remove this equipment from the project?"
                        >
                          Remove
                        </QuickActionForm>
                      </div>
                    ) : null}
                  </CardBody>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {canEdit ? (
        <Card>
          <CardHeader title="Add equipment" />
          <CardBody>
            <ActionForm action={saveLiftAction} resetOnSuccess>
              <LiftFields projectId={project.id} />
              <SubmitButton size="grande">Add equipment</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
