/**
 * Scheda "Sintesi": anagrafica, contatto cliente e cambio di stato.
 */
import Link from "next/link";
import { MapPin, PhoneCall } from "lucide-react";
import { registerCustomerContactAction } from "@/app/actions/readiness";
import {
  duplicateProjectAction,
  updateProjectStatusAction,
} from "@/app/actions/projects";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  CheckboxField,
  Field,
  InfoRow,
  Select,
  TextInput,
} from "@/components/ui";
import type { Role } from "@/lib/domain/enums";
import { ALLOWED_TRANSITIONS, canSetStatus } from "@/lib/domain/workflow";
import { asMacroArea, asPriority, asProjectStatus } from "@/lib/domain/coerce";
import {
  MACRO_AREA_LABELS,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
} from "@/lib/domain/labels";
import type { ProjectDetail } from "@/lib/services/project-context";
import { formatDateTime, formatDay, toDateInputValue } from "@/lib/utils/dates";
import { ExternalHttpsLink } from "@/components/domain/external-https-link";

export function SummaryPanel({
  project,
  role,
  canRegisterContact,
  canChangeStatus,
  canDuplicate,
}: {
  project: ProjectDetail;
  role: Role;
  canRegisterContact: boolean;
  canChangeStatus: boolean;
  canDuplicate: boolean;
}) {
  const status = asProjectStatus(project.status);
  const nextStatuses = ALLOWED_TRANSITIONS[status].filter((target) =>
    canSetStatus(role, target),
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Project record" />
        <CardBody>
          <dl className="divide-y divide-slate-100">
            <InfoRow label="Customer">{project.customerName}</InfoRow>
            <InfoRow label="Title">{project.title}</InfoRow>
            <InfoRow label="Site">
              {project.siteAddress}
              {project.zipCode ? `, ${project.zipCode}` : ""} {project.city} (
              {project.province}) - {project.region}
              {project.mapsUrl ? (
                <ExternalHttpsLink
                  href={project.mapsUrl}
                  className="ml-2 inline-flex items-center gap-1 font-semibold text-brand-700 underline"
                  testId="summary-maps-link"
                >
                  <MapPin className="size-4" aria-hidden="true" />
                  Open the map
                </ExternalHttpsLink>
              ) : null}
            </InfoRow>
            <InfoRow label="Macro-area">
              {MACRO_AREA_LABELS[asMacroArea(project.macroArea)]}
            </InfoRow>
            <InfoRow label="Customer contact">
              {project.contactName ?? "Not provided"}
              {project.contactPhone ? ` - ${project.contactPhone}` : ""}
              {project.contactEmail ? ` - ${project.contactEmail}` : ""}
            </InfoRow>
            <InfoRow label="Responsible planner">
              {project.planner?.fullName ?? "Not assigned"}
            </InfoRow>
            <InfoRow label="Installer supplier">
              {project.supplier?.name ?? "To assign"}
            </InfoRow>
            <InfoRow label="Priority">
              {PRIORITY_LABELS[asPriority(project.priority)]}
              {project.hasContractConstraint ? (
                <Badge tone="giallo" className="ml-2">
                  Contractual constraint
                </Badge>
              ) : null}
            </InfoRow>
            <InfoRow label="Requested dates">
              Customer target: {formatDay(project.customerTargetDate)} - window:{" "}
              {formatDay(project.earliestDate)} / {formatDay(project.latestDate)}
            </InfoRow>
            {project.description ? (
              <InfoRow label="Description">{project.description}</InfoRow>
            ) : null}
            {project.externalLink ? (
              <InfoRow label="External link">
                <ExternalHttpsLink
                  href={project.externalLink}
                  className="font-semibold text-brand-700 underline"
                  testId="summary-external-link"
                >
                  Open the link
                </ExternalHttpsLink>
              </InfoRow>
            ) : null}
            <InfoRow label="Last update">
              {formatDateTime(project.updatedAt)}
            </InfoRow>
          </dl>
        </CardBody>
      </Card>

      {canRegisterContact ? (
        <Card>
          <CardHeader
            title="Customer contact"
            description="Contact with the customer is always handled by the company."
            icon={<PhoneCall className="size-5 text-brand-600" aria-hidden="true" />}
            action={
              <Badge tone={project.customerContacted ? "verde" : "giallo"}>
                {project.customerContacted
                  ? `Contacted on ${formatDay(project.customerContactedAt)}`
                  : "To contact"}
              </Badge>
            }
          />
          <CardBody>
            <ActionForm action={registerCustomerContactAction}>
              <input type="hidden" name="projectId" value={project.id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Contact outcome" htmlFor="contactOutcome" required>
                  <Select
                    id="contactOutcome"
                    name="outcome"
                    defaultValue="DATA_CONCORDATA"
                  >
                    <option value="DATA_CONCORDATA">
                      Contacted and date agreed
                    </option>
                    <option value="CONTATTATO">Contacted, date to be set</option>
                    <option value="NON_RAGGIUNGIBILE">Not reachable</option>
                  </Select>
                </Field>
                <Field
                  label="Agreed date"
                  htmlFor="contactAgreedDate"
                  hint="Required if you chose an agreed date."
                >
                  <TextInput
                    id="contactAgreedDate"
                    name="agreedDate"
                    type="date"
                    defaultValue={toDateInputValue(project.agreedDate)}
                  />
                </Field>
                <Field label="Short note" htmlFor="contactNote" className="sm:col-span-2">
                  <TextInput id="contactNote" name="note" maxLength={150} />
                </Field>
              </div>
              <SubmitButton size="grande">Record contact outcome</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      ) : null}

      {canChangeStatus && nextStatuses.length > 0 ? (
        <Card>
          <CardHeader
            title="Project status"
            description={`Current status: ${PROJECT_STATUS_LABELS[status]}.`}
          />
          <CardBody>
            <ActionForm action={updateProjectStatusAction}>
              <input type="hidden" name="projectId" value={project.id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="New status" htmlFor="projectStatus" required>
                  <Select id="projectStatus" name="status" defaultValue={nextStatuses[0]}>
                    {nextStatuses.map((target) => (
                      <option key={target} value={target}>
                        {PROJECT_STATUS_LABELS[target]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Reason" htmlFor="projectStatusReason">
                  <TextInput id="projectStatusReason" name="reason" maxLength={150} />
                </Field>
              </div>
              <SubmitButton>Update status</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      ) : null}

      {canDuplicate ? (
        <Card>
          <CardHeader
            title="Duplicate the project"
            description="Copy the record, technical data and readiness into a new project."
          />
          <CardBody>
            <ActionForm action={duplicateProjectAction}>
              <input type="hidden" name="projectId" value={project.id} />
              <Field
                label="New project code"
                htmlFor="duplicateCode"
                required
                hint={`The current code is ${project.code}.`}
              >
                <TextInput
                  id="duplicateCode"
                  name="code"
                  required
                  maxLength={30}
                  placeholder={`${project.code}-BIS`}
                />
              </Field>
              <CheckboxField
                name="includePlanning"
                label="Also copy the planning (crew and period)"
              />
              <SubmitButton variant="secondario">Create the copy</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      ) : null}

      {project.finalOutcome ? (
        <Card>
          <CardHeader title="Activity closure" />
          <CardBody>
            <dl className="divide-y divide-slate-100">
              <InfoRow label="Actual end">{formatDay(project.actualEnd)}</InfoRow>
              <InfoRow label="Actual days">{project.actualDays ?? "-"}</InfoRow>
              <InfoRow label="Actual technicians">
                {project.actualTechnicians ?? "-"}
              </InfoRow>
              {project.finalNote ? (
                <InfoRow label="Final notes">{project.finalNote}</InfoRow>
              ) : null}
            </dl>
          </CardBody>
        </Card>
      ) : null}

      <p className="text-sm text-slate-500">
        Need to change the project record?{" "}
        <Link
          href={`/commesse/${project.id}/modifica`}
          className="font-semibold text-brand-700 underline"
        >
          Open the edit form
        </Link>
        .
      </p>
    </div>
  );
}
