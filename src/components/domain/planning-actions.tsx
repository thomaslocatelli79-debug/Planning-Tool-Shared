"use client";

/**
 * Azioni della pianificazione: richieste modifica installatore, conferma
 * Planner, Green Light e avanzamento.
 */
import { useState } from "react";
import { installationDiscrepancies } from "@/lib/domain/installation-discrepancy";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import {
  addActivityUpdateAction,
  completeActivityAction,
  confirmPlanningAction,
  forcePlanningAction,
  revokeGreenLightAction,
} from "@/app/actions/planning";
import { plannerDecideInstallerProposalAction } from "@/app/actions/work-card";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  Card,
  CardBody,
  CardHeader,
  Field,
  Panel,
  Select,
  TextArea,
  TextInput,
} from "@/components/ui";
import { InstalledProductsFields } from "@/components/domain/installed-products-fields";
import { ACTIVITY_UPDATE_TYPES, FINAL_OUTCOMES } from "@/lib/domain/enums";
import { ACTIVITY_UPDATE_LABELS, FINAL_OUTCOME_LABELS } from "@/lib/domain/labels";
import type {
  InstallationContractorChoice,
  InstallationProductChoice,
} from "@/lib/domain/installation-quantity";
import { toDateInputValue } from "@/lib/utils/dates";

export function CounterProposalEvaluation({
  projectId,
  proposal,
}: {
  projectId: string;
  proposal: {
    id: string;
    label: string;
    startLabel: string;
    endLabel: string;
    teamLabel: string;
    technicians: number | null;
    durationDays: number | null;
    motivation: string | null;
    author: string;
    startDate?: string;
    teamId?: string | null;
  };
}) {
  return (
    <Card>
      <CardHeader
        title="Installer change requests"
        description={`${proposal.teamLabel} — proposed from ${proposal.startLabel} to ${proposal.endLabel}.`}
      />
      <CardBody className="space-y-3">
        <Panel tone="blu" title={`Reason from ${proposal.author}`}>
          {proposal.motivation ?? "No reason given."}
        </Panel>

        <ActionForm action={plannerDecideInstallerProposalAction}>
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="proposalId" value={proposal.id} />
          <Field label="Note" htmlFor="counterEvaluationNote">
            <TextInput id="counterEvaluationNote" name="note" maxLength={300} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <SubmitButton
              variant="successo"
              size="grande"
              name="decision"
              value="ACCEPT"
            >
              Accept
            </SubmitButton>
            <SubmitButton
              variant="pericolo"
              name="decision"
              value="REJECT"
              confirmMessage="Decline the request? The plan is not affected."
            >
              Decline
            </SubmitButton>
            <SubmitButton
              variant="secondario"
              name="decision"
              value="MANUAL"
              confirmMessage="Close the request and handle it manually from Planning?"
            >
              Handle manually
            </SubmitButton>
          </div>
        </ActionForm>
      </CardBody>
    </Card>
  );
}

export function ConfirmPlanningBox({
  projectId,
  side,
  alreadyConfirmed,
}: {
  projectId: string;
  side: "AZIENDA" | "INSTALLATORE";
  alreadyConfirmed: boolean;
}) {
  if (alreadyConfirmed) {
    return (
      <Panel tone="verde" title="Confirmation recorded" icon={<CheckCircle2 className="size-5" />}>
        You have already confirmed this planning.
      </Panel>
    );
  }
  return (
    <ActionForm action={confirmPlanningAction}>
      <input type="hidden" name="projectId" value={projectId} />
      <SubmitButton variant="successo" size="grande">
        {side === "AZIENDA"
          ? "Confirm planning for the company"
          : "Confirm planning for the Installer"}
      </SubmitButton>
    </ActionForm>
  );
}

export function ForcePlanningBox({
  projectId,
  forced,
  forcedReason,
  canForce,
  enabled,
  warnings,
}: {
  projectId: string;
  forced: boolean;
  forcedReason?: string | null;
  canForce: boolean;
  enabled: boolean;
  warnings: string[];
}) {
  if (!enabled || !canForce) {
    if (forced && forcedReason) {
      return (
        <Panel tone="giallo" title="Forced planning">
          {forcedReason}
        </Panel>
      );
    }
    return null;
  }

  if (forced) {
    return (
      <Card>
        <CardHeader
          title="Forced planning"
          description="Confirmed despite open requirements. Recorded in the activity log."
          icon={<ShieldAlert className="size-5 text-amber-600" aria-hidden="true" />}
        />
        <CardBody className="space-y-3">
          <p className="text-sm text-slate-700">{forcedReason}</p>
          <ActionForm action={revokeGreenLightAction}>
            <input type="hidden" name="projectId" value={projectId} />
            <Field label="Reason for revocation" htmlFor="revokeForceReason" required>
              <TextInput id="revokeForceReason" name="reason" maxLength={300} required />
            </Field>
            <SubmitButton variant="pericolo">Cancel Force Planning</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>
    );
  }

  if (warnings.length === 0) return null;

  return (
    <Card data-testid="force-planning-box">
      <CardHeader
        title="Force Planning"
        description="Exceptional action: confirm even though requirements are incomplete. It does not bypass capacity conflicts."
        icon={<ShieldAlert className="size-5 text-amber-700" aria-hidden="true" />}
      />
      <CardBody className="space-y-3">
        <Panel tone="giallo" title="You are forcing planning even though one or more requirements are incomplete.">
          <ul className="list-disc pl-5">
            {warnings.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </Panel>
        <ActionForm action={forcePlanningAction}>
          <input type="hidden" name="projectId" value={projectId} />
          <Field
            label="Reason"
            htmlFor="forcePlanningReason"
            required
            hint="Required. It stays in the activity log."
          >
            <TextArea id="forcePlanningReason" name="reason" rows={3} maxLength={300} required />
          </Field>
          <div className="flex flex-wrap gap-2">
            <SubmitButton variant="pericolo" data-testid="force-planning-confirm">
              CONFIRM FORCE PLANNING
            </SubmitButton>
          </div>
        </ActionForm>
      </CardBody>
    </Card>
  );
}

/** @deprecated alias per compatibilità dei test storici */
export function GreenLightBox(props: {
  projectId: string;
  greenLight: boolean;
  canGrant: boolean;
  canForce: boolean;
  canRevoke: boolean;
  blockingReasons: string[];
  forcePlanningEnabled?: boolean;
  greenLightForced?: boolean;
  greenLightReason?: string | null;
}) {
  return (
    <ForcePlanningBox
      projectId={props.projectId}
      forced={Boolean(props.greenLightForced || (props.greenLight && props.canForce === false && props.blockingReasons.length > 0))}
      forcedReason={props.greenLightReason}
      canForce={props.canForce}
      enabled={Boolean(props.forcePlanningEnabled)}
      warnings={props.blockingReasons}
    />
  );
}

export function ActivityPanel({
  projectId,
  canUpdate,
  canComplete,
  defaults,
  installedProducts = [],
  extraProducts = [],
  contractors = [],
  recordedProductCodes = [],
}: {
  projectId: string;
  canUpdate: boolean;
  canComplete: boolean;
  defaults: { technicians: number | null; durationDays: number | null; endDate: Date | null };
  installedProducts?: InstallationProductChoice[];
  extraProducts?: Array<{ code: string; label: string }>;
  contractors?: InstallationContractorChoice[];
  recordedProductCodes?: string[];
}) {
  const [outcome, setOutcome] = useState("COMPLETATA_REGOLARMENTE");
  const [mismatch, setMismatch] = useState<ReturnType<typeof installationDiscrepancies>>([]);
  const [discrepancyConfirmed, setDiscrepancyConfirmed] = useState(false);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {canUpdate ? (
        <Card>
          <CardHeader
            title="Update progress"
            description="Record departure, arrival, start, suspension, or resumption."
          />
          <CardBody>
            <ActionForm action={addActivityUpdateAction} resetOnSuccess>
              <input type="hidden" name="projectId" value={projectId} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Update type" htmlFor="updateType" required>
                  <Select id="updateType" name="type" defaultValue="ATTIVITA_INIZIATA">
                    {ACTIVITY_UPDATE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {ACTIVITY_UPDATE_LABELS[type]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Technicians on site" htmlFor="updateTechnicians">
                    <TextInput
                      id="updateTechnicians"
                      name="technicians"
                      type="number"
                      min={0}
                      defaultValue={defaults.technicians ?? ""}
                    />
                  </Field>
                  <Field label="Progress %" htmlFor="updateProgress">
                    <TextInput
                      id="updateProgress"
                      name="progressPercent"
                      type="number"
                      min={0}
                      max={100}
                    />
                  </Field>
                </div>
              </div>
              <Field label="Short note" htmlFor="updateNote">
                <TextInput id="updateNote" name="note" maxLength={150} />
              </Field>
              <SubmitButton size="grande">Record update</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      ) : null}

      {canComplete ? (
        <Card>
          <CardHeader
            title="Close the activity"
            description="Record the final outcome and the actual figures."
          />
          <CardBody>
            <ActionForm
              action={completeActivityAction}
              onSubmit={(event) => {
                const form = event.currentTarget;
                const codes = [
                  ...form.querySelectorAll<HTMLInputElement>('input[name="installedProductCode"]'),
                ].map((input) => input.value);
                const quantities = [
                  ...form.querySelectorAll<HTMLInputElement>('input[name="installedQuantity"]'),
                ].map((input) => input.value.trim());
                const extraCode = form.querySelector<HTMLSelectElement>(
                  'select[name="installedExtraProductCode"]',
                )?.value;
                const extraQuantity = form
                  .querySelector<HTMLInputElement>('input[name="installedExtraQuantity"]')
                  ?.value.trim();
                const lines: Array<{ productCode: string; quantity: number }> = [];
                for (let index = 0; index < Math.max(codes.length, quantities.length); index += 1) {
                  const raw = quantities[index] ?? "";
                  if (raw === "" || !/^\d+$/.test(raw)) continue;
                  const productCode = codes[index] ?? "";
                  if (!productCode) continue;
                  lines.push({ productCode, quantity: Number(raw) });
                }
                if (extraCode && extraQuantity && /^\d+$/.test(extraQuantity)) {
                  lines.push({ productCode: extraCode, quantity: Number(extraQuantity) });
                }
                const discrepancies = installationDiscrepancies(
                  installedProducts.map((product) => ({
                    code: product.code,
                    label: product.label,
                    quantity: product.plannedQuantity,
                  })),
                  lines,
                );
                const flag = form.querySelector<HTMLInputElement>(
                  'input[name="quantityDiscrepancyConfirmed"]',
                );
                if (discrepancies.length > 0 && flag?.value !== "1") {
                  event.preventDefault();
                  setMismatch(discrepancies);
                  setDiscrepancyConfirmed(false);
                  return;
                }
                if (!window.confirm("Confirm closing this activity?")) {
                  event.preventDefault();
                }
              }}
            >
              <input type="hidden" name="projectId" value={projectId} />
              <input
                type="hidden"
                name="quantityDiscrepancyConfirmed"
                value={discrepancyConfirmed ? "1" : ""}
              />
              <Field label="Outcome" htmlFor="finalOutcome" required>
                <Select
                  id="finalOutcome"
                  name="finalOutcome"
                  value={outcome}
                  onChange={(event) => setOutcome(event.target.value)}
                >
                  {FINAL_OUTCOMES.map((outcome) => (
                    <option key={outcome} value={outcome}>
                      {FINAL_OUTCOME_LABELS[outcome]}
                    </option>
                  ))}
                </Select>
              </Field>
              <InstalledProductsFields
                key={outcome}
                products={installedProducts}
                extraProducts={extraProducts}
                contractors={contractors}
                defaultDate={toDateInputValue(defaults.endDate ?? new Date())}
                hiddenWhenNotPerformed
                outcome={outcome}
                recordedProductCodes={recordedProductCodes}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Actual end date" htmlFor="actualEnd" required>
                  <TextInput
                    id="actualEnd"
                    name="actualEnd"
                    type="date"
                    defaultValue={toDateInputValue(defaults.endDate ?? new Date())}
                    required
                  />
                </Field>
                <Field label="Actual days" htmlFor="actualDays" required>
                  <TextInput
                    id="actualDays"
                    name="actualDays"
                    type="number"
                    min={0.5}
                    step={0.5}
                    defaultValue={defaults.durationDays ?? 1}
                    required
                  />
                </Field>
                <Field label="Actual technicians" htmlFor="actualTechnicians" required>
                  <TextInput
                    id="actualTechnicians"
                    name="actualTechnicians"
                    type="number"
                    min={1}
                    defaultValue={defaults.technicians ?? 2}
                    required
                  />
                </Field>
              </div>
              <Field label="Final notes or remaining issues" htmlFor="finalNote">
                <TextArea id="finalNote" name="finalNote" maxLength={300} rows={2} />
              </Field>
              {mismatch.length > 0 ? (
                <div
                  className="rounded-lg border-2 border-amber-400 bg-amber-50 p-3 text-sm text-amber-950"
                  data-testid="quantity-mismatch-dialog"
                >
                  <p className="font-semibold">Installation quantity mismatch</p>
                  {mismatch.map((row) => (
                    <div key={row.code} className="mt-2">
                      <p>Product: {row.label}</p>
                      <p>Planned: {row.planned ?? "—"}</p>
                      <p>Installed: {row.installed}</p>
                      <p>Remaining: {row.remaining ?? "—"}</p>
                    </div>
                  ))}
                  <p className="mt-2">The recorded quantities differ from the planned quantities.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                      onClick={() => setMismatch([])}
                    >
                      Review quantities
                    </button>
                    <button
                      type="button"
                      className="rounded-lg bg-brand-700 px-3 py-2 text-sm font-semibold text-white"
                      onClick={(event) => {
                        const form = event.currentTarget.form;
                        const flag = form?.querySelector<HTMLInputElement>(
                          'input[name="quantityDiscrepancyConfirmed"]',
                        );
                        if (flag) flag.value = "1";
                        setDiscrepancyConfirmed(true);
                        setMismatch([]);
                        form?.requestSubmit();
                      }}
                    >
                      Confirm completion
                    </button>
                  </div>
                </div>
              ) : null}
              <SubmitButton variant="successo" size="grande">
                Activity completed
              </SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
