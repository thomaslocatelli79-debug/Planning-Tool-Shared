"use client";

/**
 * Scheda di lavoro v3 — unico pannello operativo golden path.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  CircleDashed,
  AlertTriangle,
  Phone,
  Users,
  ShieldCheck,
  Maximize2,
  Minimize2,
  X,
} from "lucide-react";
import type { WorkCardData } from "@/lib/services/work-card";
import { SIMPLIFIED_READINESS_RESULT_LABELS } from "@/lib/domain/simplified-readiness";
import {
  CUSTOMER_COMMUNICATION_LABELS,
  CUSTOMER_COMMUNICATION_STATUSES,
  isCustomerAccepted,
} from "@/lib/domain/customer-communication";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  installerSuggestChangeAction,
  plannerConfirmPlanningAction,
  plannerDecideInstallerProposalAction,
  saveCustomerCommunicationAction,
} from "@/app/actions/work-card";
import { saveInstallerNoteAction } from "@/app/actions/work-card-ops";
import { addCommentAction } from "@/app/actions/projects";
import { buildOperationalCheckFromProject } from "@/lib/domain/operational-check";
import {
  CIVIL_OPTIONS as SCHEDA_CIVIL,
  DELIVERY_OPTIONS,
  ELECTRICAL_OPTIONS as SCHEDA_ELEC,
  HS_DOCS_OPTIONS,
  LIFT_RESP_OPTIONS,
  LIFT_TYPE_OPTIONS as SCHEDA_LIFT_TYPES,
  SITE_ACCESS_OPTIONS,
  UNLOADING_OPTIONS,
  isSchedaOperativaComplete,
  labelForSchedaCode,
  schedaInputFromProject,
} from "@/lib/domain/scheda-operativa";
import { formatTeamIdentity } from "@/lib/domain/team-identity";
import { cn } from "@/lib/utils/cn";
import { CambiaPlanningTrigger } from "@/components/domain/cambia-planning-panel";
import { CustomerMailControls } from "@/components/domain/customer-mail-draft";
import { cancelReturnVisitAction } from "@/app/actions/matrix";
import { recordReturnVisitQuantitiesAction } from "@/app/actions/installation-quantity";
import { InstalledProductsFields } from "@/components/domain/installed-products-fields";
import type { MatrixBlock } from "@/lib/services/matrix";
import { SchedaPrintActions } from "@/components/domain/scheda-print-actions";
import { removePlanningAllocationAction } from "@/app/actions/allocation";
import {
  addAttachmentReferenceAction,
  removeAttachmentReferenceAction,
} from "@/app/actions/attachments";
import { REMOVE_PLANNING_REASONS } from "@/lib/domain/planning-allocation";
import {
  planningEntityUserLabel,
  resolvePlanningEntityFromMatrixBlock,
} from "@/lib/domain/planning-entity";
import {
  ATTACHMENT_CATEGORIES,
  ATTACHMENT_CATEGORY_LABELS,
  ATTACHMENT_VISIBILITIES,
  ATTACHMENT_VISIBILITY_LABELS,
} from "@/lib/domain/attachments";

function dayInput(value: Date | string | null | undefined): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function fmt(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  return d.toLocaleDateString("en-GB");
}

type StepState = "done" | "warn" | "todo" | "active";

export function WorkCard({
  data,
  onClose,
  isInstaller,
  onUpdated,
  canCambiaPlanning = false,
  canOverride = false,
  canManageReturns = false,
  canPrepareCustomerMail = false,
  returnVisit = null,
}: {
  data: WorkCardData;
  onClose: () => void;
  isInstaller: boolean;
  /** Ricarica i dati scheda dopo un salvataggio (barra Cliente, date, fornitore). */
  onUpdated?: () => void | Promise<void>;
  /** Ruoli azienda con pianificazione.modifica (+ canUseCambiaPlanning). */
  canCambiaPlanning?: boolean;
  canOverride?: boolean;
  canManageReturns?: boolean;
  /** Planner/Admin/Ops con contatto_cliente.registra. Mai Installer. */
  canPrepareCustomerMail?: boolean;
  returnVisit?: MatrixBlock | null;
}) {
  const [showSuggest, setShowSuggest] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [quantityFormEpoch, setQuantityFormEpoch] = useState(0);
  const [showRemove, setShowRemove] = useState(false);
  const [customerStatus, setCustomerStatus] = useState(
    data.customerCommunicationStatus,
  );
  const [supplierId, setSupplierId] = useState(data.supplierId ?? "");
  const [teamId, setTeamId] = useState(data.teamId ?? "");

  useEffect(() => {
    setCustomerStatus(data.customerCommunicationStatus);
    setSupplierId(data.supplierId ?? "");
    setTeamId(data.teamId ?? "");
  }, [
    data.customerCommunicationStatus,
    data.supplierId,
    data.teamId,
    data.projectId,
  ]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const handleUpdated = useCallback(async () => {
    await onUpdated?.();
  }, [onUpdated]);

  const handleQuantityRecorded = useCallback(async () => {
    await handleUpdated();
    setQuantityFormEpoch((value) => value + 1);
  }, [handleUpdated]);

  const selectedEntity = returnVisit
    ? resolvePlanningEntityFromMatrixBlock(returnVisit)
    : null;
  const selectedReturn = selectedEntity?.targetType === "RETURN" || selectedEntity?.targetType === "SNAG";
  const selectedLabel = selectedEntity
    ? planningEntityUserLabel(selectedEntity.targetType)
    : null;

  const teamsForSupplier = useMemo(
    () =>
      data.teams.filter((t) => !supplierId || t.supplierId === supplierId),
    [data.teams, supplierId],
  );

  const steps = useMemo(() => {
    const preplanning: StepState = data.plannedStart ? "done" : "todo";
    const readiness: StepState =
      data.simplifiedReadinessResult === "READY"
        ? "done"
        : data.simplifiedReadinessResult === "BLOCKED"
          ? "warn"
          : "todo";
    const customer: StepState = isCustomerAccepted(
      data.customerCommunicationStatus,
    )
      ? "done"
      : data.customerCommunicationStatus === "IN_ATTESA_CONFERMA" ||
          data.customerCommunicationStatus === "CONTATTATO"
        ? "active"
        : "todo";
    const installer: StepState = data.pendingProposal
      ? "warn"
      : data.plannedStart
        ? "done"
        : "todo";
    const confirm: StepState =
      data.planningStatus === "CONFERMATA" || data.greenLight
        ? "done"
        : "todo";
    return [
      { key: "pre", label: "Preplanning", state: preplanning },
      { key: "ready", label: "Readiness", state: readiness },
      { key: "cust", label: "Customer", state: customer },
      { key: "inst", label: "Installer", state: installer },
      { key: "ok", label: "Confirmation", state: confirm },
    ] as const;
  }, [data]);

  return (
    <aside
      className={cn(
        "fixed z-40 flex flex-col overflow-hidden border-slate-300 bg-[var(--color-surface)] shadow-2xl",
        expanded
          ? "inset-2 h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] rounded-xl border"
          : "inset-y-0 right-0 h-dvh max-h-dvh w-full max-w-lg border-l",
      )}
      role="dialog"
      aria-label={`Work card ${data.code}`}
      data-testid="work-card"
      data-expanded={expanded ? "1" : "0"}
    >
      <div className="shrink-0 border-b border-slate-200 bg-[linear-gradient(180deg,#0b1f33_0%,#12304d_100%)] px-3 py-2 text-white">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-200">
              Work card
            </p>
            <h2 className="text-base font-bold leading-tight">{data.code}</h2>
            <p className="truncate text-sm text-slate-200">{data.customerName}</p>
            <p className="truncate text-xs text-slate-300">
              {data.city} ({data.province}) · {data.siteAddress}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="rounded-lg p-2 text-slate-200 hover:bg-white/10"
              aria-label={expanded ? "Restore size" : "Expand to full screen"}
              title={expanded ? "Restore" : "Expand"}
              data-testid={expanded ? "work-card-restore" : "work-card-expand"}
            >
              {expanded ? (
                <Minimize2 className="size-4" aria-hidden />
              ) : (
                <Maximize2 className="size-4" aria-hidden />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-200 hover:bg-white/10"
              aria-label="Close"
              title="Close"
              data-testid="work-card-close"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        </div>
        {!isInstaller && !selectedReturn ? (
          <div
            className="mt-2 flex flex-wrap items-center gap-1.5"
            data-testid="work-card-top-actions"
          >
            {canCambiaPlanning && data.plannedStart && data.teamId ? (
              <CambiaPlanningTrigger
                compact
                projectId={data.projectId}
                projectCode={data.code}
                teams={data.teams}
                canOverride={canOverride}
                onSuccess={handleUpdated}
                targetType="MAIN_ASSIGNMENT"
                targetId={data.activeAllocations[0]?.id ?? null}
                current={{
                  teamId: data.teamId,
                  teamLabel: formatTeamIdentity({
                    supplierName: data.supplierName,
                    teamName: data.teamName,
                    teamCode: data.teamCode,
                  }),
                  startDate: data.plannedStart,
                  endDate: data.plannedEnd,
                  durationDays: data.durationDays,
                  technicians: data.technicians,
                  customerStatus: data.customerCommunicationStatus,
                  installerConfirmed: data.confirmedBySupplier,
                  greenLight: data.greenLight,
                  supplierLabel: data.supplierName,
                }}
                assignmentId={data.activeAllocations[0]?.id ?? null}
                siblingAllocations={data.activeAllocations.map((row) => ({
                  id: row.id,
                  teamCode: row.teamCode,
                  teamName: row.teamName,
                  supplierName: data.supplierName,
                }))}
              />
            ) : null}
            <ActionForm
              action={plannerConfirmPlanningAction}
              onSuccess={handleUpdated}
              className="m-0 w-auto shrink-0 space-y-0"
            >
              <input type="hidden" name="projectId" value={data.projectId} />
              <SubmitButton
                data-testid="planner-confirm-top"
                size="piccolo"
                className="min-h-8 shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold shadow-none"
                title="Move from preplanning to planning when the Operational Sheet and the customer are ready. Installer confirmation is not required."
              >
                CONFIRM INSTALLATION
              </SubmitButton>
            </ActionForm>
            {canPrepareCustomerMail ? (
              <CustomerMailControls
                projectId={data.projectId}
                pendingProblem={data.hasCustomerCausedOpenIssue}
                mode="button"
              />
            ) : null}
          </div>
        ) : null}
        <ol className="mt-2 flex flex-wrap gap-1" aria-label="Progress">
          {steps.map((s) => (
            <li
              key={s.key}
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold",
                s.state === "done" && "bg-emerald-500/90 text-white",
                s.state === "warn" && "bg-amber-400 text-amber-950",
                s.state === "active" && "bg-sky-400 text-sky-950",
                s.state === "todo" && "bg-white/15 text-slate-100",
              )}
            >
              {s.state === "done" ? (
                <Check className="size-3" aria-hidden />
              ) : s.state === "warn" ? (
                <AlertTriangle className="size-3" aria-hidden />
              ) : (
                <CircleDashed className="size-3" aria-hidden />
              )}
              {s.label}
            </li>
          ))}
        </ol>
        {canPrepareCustomerMail && !selectedReturn ? (
          <CustomerMailControls
            projectId={data.projectId}
            pendingProblem={data.hasCustomerCausedOpenIssue}
            mode="prompt"
          />
        ) : null}
      </div>

      <div
        className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-3 text-sm"
        data-testid="work-card-body"
        tabIndex={0}
      >
        {selectedReturn && returnVisit ? (
          <div
            className="rounded-lg border border-rose-300 bg-rose-50 p-2 text-rose-950"
            data-testid="selected-intervention"
            data-target-type={selectedEntity?.targetType}
          >
            <p className="text-[11px] font-bold uppercase tracking-wide">
              Selected intervention
            </p>
            <p className="text-sm font-bold">{selectedLabel}</p>
            <p className="text-xs">
              Date: {fmt(returnVisit.startDate)}
              {returnVisit.endDate &&
              fmt(returnVisit.endDate) !== fmt(returnVisit.startDate)
                ? ` → ${fmt(returnVisit.endDate)}`
                : ""}
            </p>
            <p className="text-xs">
              Crew:{" "}
              {formatTeamIdentity({
                supplierName: returnVisit.supplierName,
                teamName: returnVisit.teamName,
                teamCode: returnVisit.teamCode,
              })}
            </p>
            <p className="text-xs">
              Duration: {returnVisit.durationDays ?? 1} day
              {Math.ceil(returnVisit.durationDays ?? 1) === 1 ? "" : "s"}
            </p>
            {canCambiaPlanning && returnVisit.teamId ? (
              <div className="mt-2">
                <CambiaPlanningTrigger
                  className="w-full text-sm"
                  projectId={data.projectId}
                  projectCode={data.code}
                  teams={data.teams}
                  canOverride={canOverride}
                  onSuccess={handleUpdated}
                  targetType={selectedEntity?.targetType ?? "RETURN"}
                  targetId={selectedEntity?.targetId ?? returnVisit.returnVisitId}
                  current={{
                    teamId: returnVisit.teamId,
                    teamLabel: formatTeamIdentity({
                      supplierName: returnVisit.supplierName,
                      teamName: returnVisit.teamName,
                      teamCode: returnVisit.teamCode,
                    }),
                    startDate: returnVisit.startDate,
                    endDate: returnVisit.endDate,
                    durationDays: returnVisit.durationDays,
                    technicians: returnVisit.technicians,
                    customerStatus: null,
                    installerConfirmed: true,
                    greenLight: false,
                    supplierLabel: returnVisit.supplierName,
                  }}
                />
              </div>
            ) : null}
            {canManageReturns && returnVisit.returnVisitId ? (
              <ActionForm
                action={cancelReturnVisitAction}
                onSuccess={() => {
                  onClose();
                  handleUpdated();
                }}
                className="mt-2 space-y-2"
              >
                <input type="hidden" name="returnVisitId" value={returnVisit.returnVisitId} />
                <label className="flex items-start gap-2 text-xs">
                  <input
                    type="checkbox"
                    name="confirm"
                    value="1"
                    required
                    className="mt-0.5"
                    data-testid="manual-item-confirm"
                  />
                  <span>
                    Do you want to cancel this {selectedLabel}?
                  </span>
                </label>
                <SubmitButton size="piccolo" data-testid="cancel-return-submit">
                  Cancel {selectedLabel}
                </SubmitButton>
              </ActionForm>
            ) : null}
            {canManageReturns && returnVisit.returnVisitId ? (
              <ActionForm
                action={recordReturnVisitQuantitiesAction}
                onSuccess={handleQuantityRecorded}
                preserveOnFailure
                className="mt-3 space-y-2"
              >
                <input type="hidden" name="projectId" value={data.projectId} />
                <input type="hidden" name="returnVisitId" value={returnVisit.returnVisitId} />
                <input type="hidden" name="expectedVersion" value={data.projectVersion} />
                <div key={quantityFormEpoch}>
                  <InstalledProductsFields
                    products={data.installationForm.products}
                    extraProducts={data.installationForm.extraProducts}
                    contractors={data.installationForm.contractors}
                    defaultDate={dayInput(returnVisit.endDate ?? returnVisit.startDate ?? new Date())}
                    mode="returnVisit"
                    defaultContractorId={returnVisit.supplierId}
                  />
                  <label className="mt-2 flex items-start gap-2 text-xs">
                    <input
                      type="checkbox"
                      name="overQuantityConfirmed"
                      value="1"
                      className="mt-0.5"
                      data-testid="over-quantity-confirm"
                    />
                    <span>
                      I confirm any additional quantity above the planned remainder.
                    </span>
                  </label>
                </div>
                <SubmitButton size="piccolo" data-testid="record-return-quantities">
                  Record installed quantities
                </SubmitButton>
              </ActionForm>
            ) : null}
          </div>
        ) : null}
        {/* 5A Preplanning summary */}
        <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <h3 className="mb-2 flex items-center gap-2 font-bold text-slate-900">
            <Users className="size-4 text-[var(--color-brand)]" aria-hidden />
            {selectedReturn ? "Main project" : "Preplanning"}
          </h3>
          {selectedReturn ? (
            <p className="mb-2 text-xs text-slate-600" data-testid="main-project-dates-readonly">
              Dates of the parent project (not editable from this intervention{" "}
              {selectedLabel}).
            </p>
          ) : null}
          <dl className="grid grid-cols-2 gap-2">
            <div>
              <dt className="text-xs text-slate-500">Supplier</dt>
              <dd className="font-medium">{data.supplierName ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Crew</dt>
              <dd className="font-medium">
                {formatTeamIdentity({
                  supplierName: data.supplierName,
                  teamName: data.teamName,
                  teamCode: data.teamCode,
                })}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Official dates</dt>
              <dd className="font-medium">
                {fmt(data.plannedStart)} → {fmt(data.plannedEnd)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Duration / technicians</dt>
              <dd className="font-medium">
                {data.durationDays ?? "—"} d · {data.technicians ?? 2} tech.
              </dd>
            </div>
          </dl>
          {(data.activeAllocations?.length ?? 0) > 0 ? (
            <ul className="mt-3 space-y-1 rounded-lg border border-slate-100 bg-slate-50 p-2 text-xs">
              {data.activeAllocations.map((row) => (
                <li key={row.id}>
                  <strong>
                    {formatTeamIdentity({
                      supplierName: data.supplierName,
                      teamName: row.teamName,
                      teamCode: row.teamCode,
                    })}
                  </strong>{" "}
                  {fmt(row.startDate)} → {fmt(row.endDate)}
                  {row.allocationKind === "ADDITIONAL" ? " · extra" : ""}
                  {row.authorizedOverlap ? " · same-day merge" : ""}
                </li>
              ))}
            </ul>
          ) : null}
          {canCambiaPlanning && data.plannedStart && !selectedReturn ? (
            <div className="mt-3">
              <button
                type="button"
                data-testid="remove-from-planning-open"
                className="min-h-10 w-full rounded-lg border border-rose-300 bg-rose-50 text-sm font-semibold text-rose-900"
                onClick={() => setShowRemove((v) => !v)}
              >
                Remove from planning
              </button>
              {showRemove ? (
                <ActionForm
                  action={removePlanningAllocationAction}
                  onSuccess={handleUpdated}
                  className="mt-2 space-y-2"
                >
                  <input type="hidden" name="projectId" value={data.projectId} />
                  {data.activeAllocations[0] ? (
                    <input
                      type="hidden"
                      name="assignmentId"
                      value={data.activeAllocations[0].id}
                    />
                  ) : null}
                  <label className="block text-xs">
                    <span className="font-medium">Reason</span>
                    <select
                      name="reasonCode"
                      required
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                      defaultValue="DATA_DA_RIDEFINIRE"
                    >
                      {REMOVE_PLANNING_REASONS.map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs">
                    <span className="font-medium">Note (optional)</span>
                    <input
                      type="text"
                      name="note"
                      maxLength={150}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                    />
                  </label>
                  <p className="text-[11px] text-slate-600">
                    It does not delete the project. It frees the capacity and keeps the
                    history.
                  </p>
                  <SubmitButton data-testid="remove-from-planning-submit">
                    Confirm removal
                  </SubmitButton>
                </ActionForm>
              ) : null}
            </div>
          ) : null}
          <p className="mt-2 text-xs text-slate-600">
            Readiness status:{" "}
            <strong>
              {
                SIMPLIFIED_READINESS_RESULT_LABELS[
                  data.simplifiedReadinessResult
                ]
              }
            </strong>
            {" · "}
            Communication:{" "}
            <strong>
              {CUSTOMER_COMMUNICATION_LABELS[
                data.customerCommunicationStatus as keyof typeof CUSTOMER_COMMUNICATION_LABELS
              ] ?? data.customerCommunicationStatus}
            </strong>
          </p>
        </section>

        {/* Scheda operativa — unica fonte (sola lettura + link) */}
        <section
          className={cn(
            "rounded-xl border p-3",
            data.simplifiedReadinessResult === "READY"
              ? "border-emerald-300 bg-emerald-50/50"
              : "border-amber-300 bg-amber-50/40",
          )}
        >
          <h3 className="mb-2 flex items-center gap-2 font-bold text-slate-900">
            <ShieldCheck className="size-4 text-brand-700" aria-hidden />
            Operational Sheet
          </h3>
          {(() => {
            const scheda = schedaInputFromProject({
              hsSiteAccessStatus: data.hsSiteAccessStatus,
              hsDocsStatus: data.hsDocsStatus,
              electricalPreparationsJson: data.electricalPreparations,
              electricalOtherText: data.electricalOtherText,
              civilPreparationsJson: data.civilPreparations,
              civilOtherText: data.civilOtherText,
              otherWorksNote: data.otherWorksNote,
              deliveryStatus: data.deliveryStatus,
              unloadingStatus: data.unloadingStatus,
              liftingResponsibility: data.liftingResponsibility,
              liftingEquipmentTypesJson: data.liftingEquipmentTypes,
              liftingOtherText: data.liftingOtherText,
              liftingEquipmentOnSiteStatus: data.liftingEquipmentOnSiteStatus,
            });
            const complete = isSchedaOperativaComplete(scheda);
            const check = buildOperationalCheckFromProject({
              ...scheda,
              hsSiteAccessStatus: data.hsSiteAccessStatus,
              hsDocsStatus: data.hsDocsStatus,
              electricalPreparationsJson: data.electricalPreparations,
              electricalOtherText: data.electricalOtherText,
              civilPreparationsJson: data.civilPreparations,
              civilOtherText: data.civilOtherText,
              otherWorksNote: data.otherWorksNote,
              deliveryStatus: data.deliveryStatus,
              unloadingStatus: data.unloadingStatus,
              liftingResponsibility: data.liftingResponsibility,
              liftingEquipmentTypesJson: data.liftingEquipmentTypes,
              liftingOtherText: data.liftingOtherText,
              liftingEquipmentOnSiteStatus: data.liftingEquipmentOnSiteStatus,
              customerContacted:
                data.customerCommunicationStatus !== "NON_CONTATTATO",
              customerCommunicationStatus: data.customerCommunicationStatus,
              plannedStart: data.plannedStart,
              assignedTeamId: data.teamId,
              durationDays: data.durationDays,
              planningStatus: data.planningStatus,
              greenLight: data.greenLight,
              assignments: [
                {
                  status: "ATTIVA",
                  confirmedByCompany: data.confirmedByCompany,
                },
              ],
            });
            return (
              <>
                <p
                  className={cn(
                    "mb-2 rounded-lg px-2 py-1 text-sm font-semibold",
                    complete
                      ? "bg-emerald-100 text-emerald-900"
                      : "bg-amber-100 text-amber-950",
                  )}
                >
                  {complete
                    ? "Blocking requirements: complete."
                    : "Operational Sheet incomplete — edit it on the project page."}
                </p>
                <dl className="grid gap-1 text-sm text-slate-800 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-semibold text-slate-500">
                      Site access
                    </dt>
                    <dd>
                      {labelForSchedaCode(SITE_ACCESS_OPTIONS, scheda.siteAccess) ||
                        "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-slate-500">
                      Safety documentation
                    </dt>
                    <dd>
                      {labelForSchedaCode(HS_DOCS_OPTIONS, scheda.hsDocs) || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-slate-500">Electrical</dt>
                    <dd>
                      {scheda.electrical
                        .map((c) => labelForSchedaCode(SCHEDA_ELEC, c))
                        .join(", ") || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-slate-500">Civil</dt>
                    <dd>
                      {scheda.civil
                        .map((c) => labelForSchedaCode(SCHEDA_CIVIL, c))
                        .join(", ") || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-slate-500">Delivery</dt>
                    <dd>
                      {labelForSchedaCode(DELIVERY_OPTIONS, scheda.delivery) ||
                        "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-slate-500">Unloading</dt>
                    <dd>
                      {labelForSchedaCode(UNLOADING_OPTIONS, scheda.unloading) ||
                        "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-slate-500">Lifting equipment</dt>
                    <dd>
                      {labelForSchedaCode(
                        LIFT_RESP_OPTIONS,
                        scheda.liftResponsibility,
                      ) || "—"}
                      {scheda.liftTypes.length
                        ? ` · ${scheda.liftTypes
                            .map((c) => labelForSchedaCode(SCHEDA_LIFT_TYPES, c))
                            .join(", ")}`
                        : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-slate-500">Other works</dt>
                    <dd>{scheda.otherWorks || "—"}</dd>
                  </div>
                </dl>
                {!isInstaller ? (
                  <Link
                    href={`/commesse/${data.projectId}?sezione=operativa`}
                    className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-brand-700 px-3 text-sm font-semibold text-white"
                  >
                    Open / edit Operational Sheet
                  </Link>
                ) : null}
                {!data.greenLight && check.evaluation.missing.length > 0 ? (
                  <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-2">
                    <p className="text-sm font-bold text-rose-950">
                      Missing requirements / Check
                    </p>
                    <ul className="mt-1 list-disc pl-5 text-xs text-rose-900">
                      {check.evaluation.missing.map((m) => (
                        <li key={m.code}>{m.label}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            );
          })()}
        </section>

        {/* Nota Installatore (sola lettura per installatore — usa la chat) */}
        <section className="rounded-xl border border-slate-200 bg-white p-3">
          <h3 className="mb-2 font-bold">Installer note</h3>
          {isInstaller ? (
            <p className="text-sm text-slate-700">
              {data.installerNote?.trim() || "—"}
            </p>
          ) : (
            <ActionForm
              action={saveInstallerNoteAction}
              className="space-y-2"
              onSuccess={handleUpdated}
            >
              <input type="hidden" name="projectId" value={data.projectId} />
              <textarea
                name="note"
                maxLength={500}
                rows={2}
                defaultValue={data.installerNote ?? ""}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                placeholder="e.g. Is the power supply available? Access at 07:00?"
              />
              <SubmitButton>Save note</SubmitButton>
            </ActionForm>
          )}
        </section>

        {/* 5C Customer communication */}
        {!isInstaller ? (
          <section className="rounded-xl border border-sky-200 bg-sky-50/50 p-3">
            <h3 className="mb-2 flex items-center gap-2 font-bold">
              <Phone className="size-4 text-sky-700" aria-hidden />
              Customer communication
            </h3>
            <ActionForm
              action={saveCustomerCommunicationAction}
              className="space-y-3"
              onSuccess={handleUpdated}
            >
              <input type="hidden" name="projectId" value={data.projectId} />
              <div
                className="grid grid-cols-1 gap-2"
                role="group"
                aria-label="Communication status"
              >
                {CUSTOMER_COMMUNICATION_STATUSES.map((s) => (
                  <label
                    key={s}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium",
                      customerStatus === s
                        ? "border-sky-600 bg-sky-100"
                        : "border-slate-300 bg-white",
                    )}
                  >
                    <input
                      type="radio"
                      name="status"
                      value={s}
                      checked={customerStatus === s}
                      onChange={() => setCustomerStatus(s)}
                    />
                    {CUSTOMER_COMMUNICATION_LABELS[s]}
                  </label>
                ))}
              </div>
              <label className="block">
                <span className="font-medium">Short note</span>
                <input
                  name="note"
                  maxLength={500}
                  defaultValue={data.customerCommunicationNote ?? ""}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="font-medium">Agreed date</span>
                <input
                  type="date"
                  name="agreedStartDate"
                  defaultValue={dayInput(data.plannedStart)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
                <span className="mt-1 block text-xs text-slate-600">
                  After contacting the customer you can move the planning
                  date. If the day is occupied, an alert shows an alternative
                  date.
                </span>
              </label>
              <label className="block">
                <span className="font-medium">Supplier</span>
                <select
                  name="supplierId"
                  value={supplierId}
                  onChange={(e) => {
                    setSupplierId(e.target.value);
                    const first = data.teams.find(
                      (t) => t.supplierId === e.target.value,
                    );
                    setTeamId(first?.id ?? "");
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="">Select a supplier…</option>
                  {data.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="font-medium">Crew</span>
                <select
                  name="teamId"
                  value={teamId}
                  onChange={(e) => setTeamId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="">Select a crew…</option>
                  {teamsForSupplier.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} — {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <SubmitButton data-testid="save-customer-choice">
                Save
              </SubmitButton>
            </ActionForm>
          </section>
        ) : (
          <section className="rounded-xl border border-slate-200 p-3">
            <h3 className="font-bold">Customer</h3>
            <p>
              {CUSTOMER_COMMUNICATION_LABELS[
                data.customerCommunicationStatus as keyof typeof CUSTOMER_COMMUNICATION_LABELS
              ] ?? "—"}
            </p>
          </section>
        )}

        {/* Chat (sola scrittura installatore oltre alla richiesta modifica) */}
        <section className="rounded-xl border border-slate-200 bg-white p-3">
          <h3 className="mb-2 font-bold text-slate-900">Project chat</h3>
          <ul className="mb-3 max-h-40 space-y-2 overflow-y-auto text-xs">
            {data.recentComments.length === 0 ? (
              <li className="text-slate-500">No comments yet.</li>
            ) : (
              data.recentComments.map((c) => (
                <li key={c.id} className="rounded-lg bg-slate-50 px-2 py-1.5">
                  <p className="font-semibold text-slate-800">{c.authorName}</p>
                  <p className="text-slate-700">{c.body}</p>
                </li>
              ))
            )}
          </ul>
          <ActionForm
            action={addCommentAction}
            className="space-y-2"
            onSuccess={handleUpdated}
          >
            <input type="hidden" name="projectId" value={data.projectId} />
            <input type="hidden" name="visibility" value="CONDIVISO_FORNITORE" />
            <label className="block text-xs">
              New comment / question
              <textarea
                name="body"
                required
                minLength={2}
                rows={2}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                placeholder="Write a comment or a question…"
              />
            </label>
            <SubmitButton size="piccolo">Post comment</SubmitButton>
          </ActionForm>
          <p className="mt-2 text-xs">
            <Link
              href={`/commesse/${data.projectId}?sezione=chat`}
              className="font-semibold text-brand-700 underline"
            >
              Open the full project (read-only + chat)
            </Link>
          </p>
        </section>

        {/* Richieste modifica installatore */}
        <section
          className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3"
          data-testid="richieste-modifica"
        >
          <h3 className="mb-2 font-bold text-slate-900">
            Installer change requests
          </h3>

          {data.pendingProposal ? (
            <div className="mb-3 space-y-2" data-testid="proposal-compare">
              <p className="text-xs font-semibold uppercase text-indigo-800">
                Request pending
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-slate-300 bg-white p-2">
                  <p className="font-bold">Current plan</p>
                  <p>
                    {fmt(data.official.startDate)} → {fmt(data.official.endDate)}
                  </p>
                  <p>Crew {data.official.teamCode ?? "—"}</p>
                </div>
                <div className="rounded-lg border border-indigo-400 bg-indigo-50 p-2">
                  <p className="font-bold">Proposed date</p>
                  <p>{fmt(data.pendingProposal.startDate)}</p>
                  <p className="mt-1 text-indigo-900">
                    {data.pendingProposal.motivation}
                  </p>
                </div>
              </div>
              {!isInstaller ? (
                <ActionForm
                  action={plannerDecideInstallerProposalAction}
                  className="space-y-2"
                  onSuccess={handleUpdated}
                >
                  <input type="hidden" name="projectId" value={data.projectId} />
                  <input
                    type="hidden"
                    name="proposalId"
                    value={data.pendingProposal.id}
                  />
                  <div className="flex flex-wrap gap-2">
                    <SubmitButton name="decision" value="ACCEPT">
                      Accept
                    </SubmitButton>
                    <button
                      type="submit"
                      name="decision"
                      value="REJECT"
                      className="min-h-11 rounded-lg border border-rose-400 px-3 font-semibold text-rose-800"
                    >
                      Decline
                    </button>
                    <button
                      type="submit"
                      name="decision"
                      value="MANUAL"
                      className="min-h-11 rounded-lg border border-slate-400 bg-white px-3 font-semibold text-slate-900"
                    >
                      Handle manually
                    </button>
                  </div>
                  <details className="rounded-lg border border-slate-300 bg-white p-2">
                    <summary className="cursor-pointer font-medium">
                      Edit and accept
                    </summary>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <input type="hidden" name="decision" value="EDIT_ACCEPT" />
                      <label className="block text-xs">
                        Date
                        <input
                          type="date"
                          name="startDate"
                          defaultValue={dayInput(data.pendingProposal.startDate)}
                          className="mt-1 w-full rounded border px-2 py-1"
                        />
                      </label>
                      <label className="block text-xs">
                        Duration
                        <input
                          type="number"
                          name="durationDays"
                          step={0.5}
                          defaultValue={data.pendingProposal.durationDays ?? 1}
                          className="mt-1 w-full rounded border px-2 py-1"
                        />
                      </label>
                      <label className="col-span-2 block text-xs">
                        Crew
                        <select
                          name="teamId"
                          defaultValue={data.pendingProposal.teamId ?? ""}
                          className="mt-1 w-full rounded border px-2 py-1"
                        >
                          {data.teams.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.code} — {t.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <SubmitButton>Save and accept</SubmitButton>
                    </div>
                  </details>
                </ActionForm>
              ) : (
                <p className="text-xs text-indigo-900">
                  Waiting for the Planner. The official plan has not changed.
                </p>
              )}
            </div>
          ) : (
            <p className="mb-2 text-xs text-slate-600">
              No open requests.
            </p>
          )}

          {isInstaller ? (
            <div className="space-y-2">
              <p className="text-xs text-slate-700">
                Read-only card. If the date does not work, propose a
                change: the Planner decides and the plan does not change
                automatically.
              </p>
              <button
                type="button"
                className="min-h-11 w-full rounded-lg border border-indigo-400 bg-white px-3 font-semibold text-indigo-900"
                onClick={() => setShowSuggest((v) => !v)}
              >
                PROPOSE A CHANGE
              </button>
              {showSuggest ? (
                <ActionForm
                  action={installerSuggestChangeAction}
                  className="space-y-2 rounded-lg border border-indigo-200 bg-white p-2"
                  onSuccess={handleUpdated}
                >
                  <input type="hidden" name="projectId" value={data.projectId} />
                  <label className="block text-xs">
                    Proposed date
                    <input
                      type="date"
                      name="startDate"
                      required
                      defaultValue={dayInput(data.plannedStart)}
                      className="mt-1 w-full rounded border px-2 py-2"
                    />
                  </label>
                  <label className="block text-xs">
                    Current duration: {data.durationDays ?? "—"} d — proposed duration
                    <input
                      type="number"
                      name="durationDays"
                      min={0.5}
                      step={0.5}
                      defaultValue={data.durationDays ?? 1}
                      className="mt-1 w-full rounded border px-2 py-2"
                    />
                  </label>
                  <label className="block text-xs">
                    Reason (optional)
                    <input
                      name="reason"
                      className="mt-1 w-full rounded border px-2 py-2"
                      placeholder="Why you propose a different date or duration"
                    />
                  </label>
                  <SubmitButton data-testid="installer-suggest">
                    Send proposal
                  </SubmitButton>
                </ActionForm>
              ) : null}
            </div>
          ) : null}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-3">
          <h3 className="mb-2 font-bold">Attachments</h3>
          {!data.attachmentConfig?.enabled ? (
            <p className="text-xs text-slate-600">
              Attachments are disabled in configuration. Files stay in the
              company IT repository.
            </p>
          ) : (
            <>
              {data.attachmentConfig.deferredSharePoint ? (
                <p className="mb-2 text-xs text-amber-900">
                  SharePoint integration is not configured. Only HTTPS
                  links to the repository can be saved.
                </p>
              ) : null}
              <ul className="space-y-1 text-xs">
                {(data.attachments ?? []).map((row) => (
                  <li
                    key={row.id}
                    className="flex items-start justify-between gap-2 rounded border border-slate-100 px-2 py-1"
                  >
                    <div>
                      <a
                        href={row.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[var(--color-brand)] underline"
                      >
                        {row.displayName}
                      </a>
                      <div className="text-slate-600">
                        {ATTACHMENT_CATEGORY_LABELS[
                          row.category as keyof typeof ATTACHMENT_CATEGORY_LABELS
                        ] ?? row.category}{" "}
                        ·{" "}
                        {ATTACHMENT_VISIBILITY_LABELS[
                          row.visibility as keyof typeof ATTACHMENT_VISIBILITY_LABELS
                        ] ?? row.visibility}
                      </div>
                    </div>
                    {!isInstaller ? (
                      <ActionForm action={removeAttachmentReferenceAction}>
                        <input type="hidden" name="attachmentId" value={row.id} />
                        <SubmitButton className="text-[11px]">Remove ref.</SubmitButton>
                      </ActionForm>
                    ) : null}
                  </li>
                ))}
              </ul>
              {data.attachmentConfig.canAddReference && !isInstaller ? (
                <ActionForm
                  action={addAttachmentReferenceAction}
                  onSuccess={handleUpdated}
                  className="mt-2 space-y-2"
                >
                  <input type="hidden" name="projectId" value={data.projectId} />
                  <label className="block text-xs">
                    File name
                    <input
                      name="displayName"
                      required
                      className="mt-1 w-full rounded border border-slate-300 px-2 py-1"
                    />
                  </label>
                  <label className="block text-xs">
                    HTTPS link
                    <input
                      name="externalUrl"
                      type="url"
                      required
                      placeholder="https://"
                      className="mt-1 w-full rounded border border-slate-300 px-2 py-1"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block text-xs">
                      Category
                      <select
                        name="category"
                        className="mt-1 w-full rounded border border-slate-300 px-2 py-1"
                        defaultValue="FOTO_SITO"
                      >
                        {ATTACHMENT_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {ATTACHMENT_CATEGORY_LABELS[c]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-xs">
                      Visibility
                      <select
                        name="visibility"
                        className="mt-1 w-full rounded border border-slate-300 px-2 py-1"
                        defaultValue="INTERNO"
                      >
                        {ATTACHMENT_VISIBILITIES.map((v) => (
                          <option key={v} value={v}>
                            {ATTACHMENT_VISIBILITY_LABELS[v]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <SubmitButton>Add reference</SubmitButton>
                </ActionForm>
              ) : null}
            </>
          )}
        </section>

        <button
          type="button"
          className="text-xs font-semibold text-slate-600 underline"
          onClick={() => setShowAdvanced((v) => !v)}
        >
          {showAdvanced ? "Hide" : "Advanced details"}
        </button>
        {showAdvanced ? (
          <div className="rounded-lg border border-dashed border-slate-300 p-2 text-xs">
            <Link
              href={`/commesse/${data.projectId}?sezione=readiness`}
              className="font-semibold text-[var(--color-brand)]"
            >
              Open detailed readiness (20 items)
            </Link>
            <span className="mx-2">·</span>
            <Link
              href={`/commesse/${data.projectId}`}
              className="font-semibold text-[var(--color-brand)]"
            >
              Full project
            </Link>
          </div>
        ) : null}
      </div>

      <div className="shrink-0 flex flex-wrap gap-2 border-t border-slate-200 bg-white p-3">
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 flex-1 rounded-lg border border-slate-300 px-3 font-semibold"
        >
          Back to the matrix
        </button>
        {!isInstaller ? (
          <div className="w-full">
            <SchedaPrintActions projectId={data.projectId} />
          </div>
        ) : null}
      </div>
    </aside>
  );
}
