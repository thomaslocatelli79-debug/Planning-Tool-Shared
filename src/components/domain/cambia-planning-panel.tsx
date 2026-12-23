"use client";

/**
 * CAMBIA PLANNING — ripianificazione ufficiale (non confondere con richiesta Installatore).
 * Causa obbligatoria; su conflitto mostra prima data libera e alternative.
 * Stesso motore usato dal drag & drop della matrice.
 */
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarClock, X } from "lucide-react";
import {
  changePlanningAction,
  type ReplanningConflictPayload,
} from "@/app/actions/replanning";
import { REPLANNING_CAUSES } from "@/lib/domain/replanning";
import { DEFAULT_PROBLEM_RESOLUTIONS } from "@/lib/domain/problem-resolution";
import type { ActionResult } from "@/lib/errors";
import { Field, Select, TextInput, TextArea } from "@/components/ui";
import { SubmitButton, ActionMessage } from "@/components/ui/action-form";
import { cn } from "@/lib/utils/cn";
import { formatTeamIdentity } from "@/lib/domain/team-identity";
import {
  isSecondaryPlanningEntity,
  planningEntityUserLabel,
  type PlanningEntityType,
} from "@/lib/domain/planning-entity";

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

export type CambiaPlanningTeam = {
  id: string;
  code: string;
  name: string;
  supplierId?: string | null;
  supplierName?: string | null;
  defaultTechnicians?: number;
};

export type CambiaPlanningCurrent = {
  teamId: string | null;
  teamLabel: string | null;
  startDate: Date | string | null;
  endDate: Date | string | null;
  durationDays: number | null;
  technicians: number | null;
  customerStatus: string | null;
  installerConfirmed: boolean;
  greenLight: boolean;
  supplierLabel?: string | null;
};

function asConflict(
  details: unknown,
): ReplanningConflictPayload | null {
  if (!details || typeof details !== "object") return null;
  const d = details as ReplanningConflictPayload;
  if (d.code !== "CONFLITTO_PIANIFICAZIONE") return null;
  return d;
}

export function CambiaPlanningPanel({
  open,
  onClose,
  projectId,
  projectCode,
  teams,
  current,
  canOverride = false,
  initialStartDate,
  initialEndDate,
  initialTeamId,
  openIssues = [],
  onSuccess,
  allocationMode = "MOVE",
  assignmentId,
  targetType = "MAIN_ASSIGNMENT",
  targetId,
  initialReasonCode,
  siblingAllocations = [],
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectCode: string;
  teams: CambiaPlanningTeam[];
  current: CambiaPlanningCurrent;
  canOverride?: boolean;
  /** Prefill (es. drop matrice / Sposta). */
  initialStartDate?: string;
  initialEndDate?: string;
  initialTeamId?: string;
  openIssues?: Array<{ id: string; label: string }>;
  onSuccess?: () => void;
  allocationMode?: "MOVE" | "ADD_RESOURCE" | "SAME_DAY_MERGE";
  assignmentId?: string | null;
  targetType?: PlanningEntityType;
  targetId?: string | null;
  initialReasonCode?: string;
  siblingAllocations?: Array<{
    id: string;
    teamCode: string;
    teamName: string;
    supplierName?: string | null;
  }>;
}) {
  const router = useRouter();
  const [state, formAction] = useActionState<ActionResult | null, FormData>(
    changePlanningAction,
    null,
  );
  const [reasonCode, setReasonCode] = useState(initialReasonCode || "");
  const [authorizeMerge, setAuthorizeMerge] = useState(
    allocationMode === "SAME_DAY_MERGE",
  );
  const [syncScope, setSyncScope] = useState("");
  const [syncSelected, setSyncSelected] = useState<string[]>([]);
  const [showSync, setShowSync] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const pendingSubmit = useRef(false);
  const [startDate, setStartDate] = useState(
    initialStartDate || dayInput(current.startDate),
  );
  const [endDate, setEndDate] = useState(
    initialEndDate || dayInput(current.endDate),
  );
  const [teamId, setTeamId] = useState(
    initialTeamId || current.teamId || teams[0]?.id || "",
  );

  useEffect(() => {
    if (!open) return;
    setStartDate(initialStartDate || dayInput(current.startDate));
    setEndDate(initialEndDate || dayInput(current.endDate));
    setTeamId(initialTeamId || current.teamId || teams[0]?.id || "");
    setReasonCode(initialReasonCode || "");
    setAuthorizeMerge(allocationMode === "SAME_DAY_MERGE");
    setSyncScope("");
    setShowSync(false);
    setSyncSelected(
      siblingAllocations.filter((row) => row.id !== assignmentId).map((row) => row.id),
    );
  }, [
    open,
    initialStartDate,
    initialEndDate,
    initialTeamId,
    initialReasonCode,
    allocationMode,
    current.startDate,
    current.endDate,
    current.teamId,
    teams,
  ]);

  useEffect(() => {
    if (state?.ok) {
      onSuccess?.();
      router.refresh();
      onClose();
    }
  }, [state, onSuccess, onClose, router]);

  useEffect(() => {
    if (!pendingSubmit.current || !syncScope) return;
    pendingSubmit.current = false;
    formRef.current?.requestSubmit();
  }, [syncScope]);

  const conflict = !state?.ok ? asConflict(state?.details) : null;
  const secondary = isSecondaryPlanningEntity(targetType);
  const resolvedTargetId = (targetId || assignmentId || "").trim();
  const causeRequiresOther = useMemo(
    () =>
      REPLANNING_CAUSES.some(
        (c) => c.code === reasonCode && "requiresText" in c && c.requiresText,
      ),
    [reasonCode],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-2 sm:items-center sm:p-4"
      role="presentation"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cambia-planning-title"
        data-testid="cambia-planning-panel"
        className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-300 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-rose-800">
              Official action
            </p>
            <h2
              id="cambia-planning-title"
              className="text-lg font-bold text-rose-950"
            >
              {secondary
                ? `CHANGE PLANNING — INTERVENTION — ${planningEntityUserLabel(targetType)}`
                : `CHANGE PLANNING — ${projectCode}`}
            </h2>
            <p className="text-xs text-rose-900">
              {secondary
                ? "Changes only the selected item. The main project stays unchanged."
                : "Changes the official planning. A cause is required; nothing is saved silently."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-rose-800 hover:bg-rose-100"
            aria-label="Close"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <form
          ref={formRef}
          action={formAction}
          className="space-y-4 p-4"
          onSubmit={(event) => {
            const others = siblingAllocations.filter((row) => row.id !== assignmentId);
            const dateChanged =
              startDate !== dayInput(current.startDate) ||
              endDate !== dayInput(current.endDate);
            if (
              !secondary &&
              allocationMode === "MOVE" &&
              others.length > 0 &&
              dateChanged &&
              !syncScope
            ) {
              event.preventDefault();
              setShowSync(true);
            }
          }}
        >
          <input type="hidden" name="projectId" value={projectId || (targetType === "CAPACITY_BLOCK" ? "__block__" : "")} />
          <input type="hidden" name="allocationMode" value={secondary ? "MOVE" : allocationMode} />
          <input type="hidden" name="targetType" value={targetType} data-testid="cambia-planning-target-type" />
          <input type="hidden" name="targetId" value={resolvedTargetId} data-testid="cambia-planning-target-id" />
          {syncScope ? <input type="hidden" name="syncScope" value={syncScope} /> : null}
          {syncScope === "SELECTED" ? (
            <input type="hidden" name="syncAssignmentIds" value={syncSelected.join(",")} />
          ) : null}
          {assignmentId ? (
            <input type="hidden" name="assignmentId" value={assignmentId} />
          ) : null}
          {authorizeMerge ? (
            <input type="hidden" name="authorizeSameDayMerge" value="1" />
          ) : null}
          <ActionMessage state={state} />
          {allocationMode === "ADD_RESOURCE" ? (
            <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-950">
              Add a second crew to the same project. The first
              assignment is not overwritten.
            </p>
          ) : null}
          {authorizeMerge ? (
            <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
              Same-day merge: both projects stay visible and
              use capacity in an authorised way.
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <section className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <h3 className="mb-2 flex items-center gap-1 text-sm font-bold text-slate-800">
                <CalendarClock className="size-4" aria-hidden />
                CURRENT
              </h3>
              <dl className="space-y-1 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Period</dt>
                  <dd className="font-medium">
                    {fmt(current.startDate)} → {fmt(current.endDate)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Crew / supplier</dt>
                  <dd className="font-medium">{current.teamLabel ?? "—"}</dd>
                  {current.supplierLabel ? (
                    <dd className="text-xs text-slate-600">{current.supplierLabel}</dd>
                  ) : null}
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Duration / technicians</dt>
                  <dd className="font-medium">
                    {current.durationDays ?? "—"} days
                    {secondary && targetType === "CAPACITY_BLOCK"
                      ? " occupied"
                      : ` · ${current.technicians ?? 2} technicians`}
                  </dd>
                </div>
                {!secondary ? (
                <div>
                  <dt className="text-xs text-slate-500">Status</dt>
                  <dd className="text-xs">
                    Customer: {current.customerStatus ?? "—"} · Installer:{" "}
                    {current.installerConfirmed ? "ok" : "to be checked"}
                  </dd>
                </div>
                ) : null}
              </dl>
            </section>

            <section className="rounded-lg border border-rose-200 bg-rose-50/40 p-3">
              <h3 className="mb-2 text-sm font-bold text-rose-950">NEW</h3>
              <div className="space-y-2">
                <Field label="Crew" htmlFor="cambia-team" required>
                  <Select
                    id="cambia-team"
                    name="teamId"
                    value={teamId}
                    onChange={(e) => setTeamId(e.target.value)}
                    required
                  >
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {formatTeamIdentity({
                          supplierName: t.supplierName,
                          teamName: t.name,
                          teamCode: t.code,
                        })}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Start date" htmlFor="cambia-start" required>
                  <TextInput
                    id="cambia-start"
                    name="startDate"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                  />
                </Field>
                <Field label="End date" htmlFor="cambia-end" required>
                  <TextInput
                    id="cambia-end"
                    name="endDate"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                  />
                </Field>
                {targetType === "CAPACITY_BLOCK" ? null : (
                <Field label="Technicians" htmlFor="cambia-tec">
                  <TextInput
                    id="cambia-tec"
                    name="technicians"
                    type="number"
                    min={1}
                    max={50}
                    defaultValue={current.technicians ?? 2}
                  />
                </Field>
                )}
              </div>
            </section>
          </div>

          {conflict ? (
            <div
              className="rounded-lg border-2 border-rose-400 bg-rose-50 p-3 text-sm text-rose-950"
              data-testid="cambia-planning-conflict"
            >
              <p className="flex items-start gap-2 font-bold">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                PLANNING CONFLICT
              </p>
              <p className="mt-1">
                {conflict.conflict.teamCode} — {conflict.conflict.teamName}:{" "}
                occupied by {conflict.conflict.conflictingProjectCode} (
                {conflict.conflict.startDate} → {conflict.conflict.endDate})
              </p>
              {conflict.firstFreeSameTeam ? (
                <p className="mt-2 font-semibold">
                  First free date for the same crew:{" "}
                  {conflict.firstFreeSameTeam.startDate} →{" "}
                  {conflict.firstFreeSameTeam.endDate}
                </p>
              ) : (
                <p className="mt-2 text-xs">
                  No free date found in the search window.
                </p>
              )}
              {conflict.alternativeTeams.length > 0 ? (
                <div className="mt-2">
                  <p className="font-semibold">Alternative crews</p>
                  <ul className="mt-1 list-disc pl-5 text-xs">
                    {conflict.alternativeTeams.map((t) => (
                      <li key={t.teamId}>
                        {t.teamCode} — {t.teamName}: available from{" "}
                        {t.startDate}
                        {!t.sameSupplier
                          ? " (other supplier — explicit decision)"
                          : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {!authorizeMerge && !secondary ? (
                <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-2">
                  <p className="font-semibold text-amber-950">
                    This crew already has a project on the same day.
                    Merge the activities on the same day?
                  </p>
                  <button
                    type="button"
                    data-testid="authorize-same-day-merge"
                    className="mt-2 min-h-10 rounded-lg bg-amber-800 px-3 text-sm font-bold text-white"
                    onClick={() => {
                      setAuthorizeMerge(true);
                      if (!reasonCode) setReasonCode("UNIONE_STESSO_GIORNO");
                    }}
                  >
                    Merge
                  </button>
                  <p className="mt-1 text-xs text-amber-900">
                    Cancel closes without saving. Without Merge the conflict stays a block.
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          <Field label="Replanning cause" htmlFor="cambia-cause" required>
            <Select
              id="cambia-cause"
              name="reasonCode"
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value)}
              required
            >
              <option value="">Select a cause…</option>
              {REPLANNING_CAUSES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>

          {causeRequiresOther ? (
            <Field label="Details (Other)" htmlFor="cambia-other" required>
              <TextInput
                id="cambia-other"
                name="reasonOther"
                maxLength={150}
                required
              />
            </Field>
          ) : null}

          <Field label="Note" htmlFor="cambia-note" optional>
            <TextArea id="cambia-note" name="note" rows={2} maxLength={150} />
          </Field>

          {openIssues.length > 0 && !secondary ? (
            <Field label="Linked issue" htmlFor="cambia-issue">
              <Select id="cambia-issue" name="existingIssueId" defaultValue={openIssues[0]?.id ?? ""}>
                <option value="">None (cause only)</option>
                {openIssues.map((issue) => (
                  <option key={issue.id} value={issue.id}>
                    {issue.label}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          {!secondary ? (
          <Field
            label="How was it resolved?"
            htmlFor="cambia-resolution"
            hint="Used for statistics. No text is required."
          >
            <Select id="cambia-resolution" name="resolutionCategory" defaultValue="RIPIANIFICATO">
              {DEFAULT_PROBLEM_RESOLUTIONS.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </Select>
          </Field>
          ) : null}

          {!secondary ? (
          <Field label="Resolution note" htmlFor="cambia-res-note" optional>
            <TextInput id="cambia-res-note" name="resolutionNote" maxLength={300} />
          </Field>
          ) : null}

          {canOverride ? (
            <Field
              label="Override reason (only if checks are blocked)"
              htmlFor="cambia-override"
            >
              <TextInput id="cambia-override" name="overrideReason" maxLength={300} />
            </Field>
          ) : null}

          <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 flex-1 rounded-lg border border-slate-300 px-3 font-semibold"
            >
              Cancel
            </button>
            <SubmitButton
              variant="pericolo"
              className="flex-1"
              data-testid="cambia-planning-submit"
            >
              Confirm planning change
            </SubmitButton>
          </div>
        </form>
        {showSync && !secondary ? (
          <div
            className="absolute inset-0 z-10 flex items-end justify-center bg-slate-900/40 p-3 sm:items-center"
            data-testid="multi-team-sync-dialog"
          >
            <div className="w-full max-w-lg rounded-xl border border-slate-300 bg-white p-4 shadow-xl">
              <h3 className="text-base font-bold text-slate-900">
                This project is also assigned to other crews
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {siblingAllocations.map((row) => (
                  <li key={row.id}>
                    {row.teamCode} / {row.teamName}
                    {row.supplierName ? ` (${row.supplierName})` : ""}
                    {row.id === assignmentId ? " — current crew" : ""}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-slate-700">
                Apply the same changes to the other crews as well?
              </p>
              {siblingAllocations.length >= 3 ? (
                <fieldset className="mt-3 space-y-1 text-sm">
                  <legend className="font-semibold">Crews to synchronise</legend>
                  {siblingAllocations
                    .filter((row) => row.id !== assignmentId)
                    .map((row) => (
                      <label key={row.id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={syncSelected.includes(row.id)}
                          onChange={(event) => {
                            setSyncSelected((prev) =>
                              event.target.checked
                                ? [...prev, row.id]
                                : prev.filter((id) => id !== row.id),
                            );
                          }}
                        />
                        {row.teamCode} / {row.teamName}
                      </label>
                    ))}
                </fieldset>
              ) : null}
              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  data-testid="sync-all-teams"
                  className="min-h-11 rounded-lg bg-rose-600 px-3 font-bold text-white"
                  onClick={() => {
                    pendingSubmit.current = true;
                    setShowSync(false);
                    setSyncScope("ALL");
                  }}
                >
                  APPLY TO ALL CREWS
                </button>
                {siblingAllocations.length >= 3 ? (
                  <button
                    type="button"
                    className="min-h-11 rounded-lg border border-rose-300 bg-rose-50 px-3 font-semibold text-rose-950"
                    onClick={() => {
                      pendingSubmit.current = true;
                      setShowSync(false);
                      setSyncScope("SELECTED");
                    }}
                  >
                    APPLY TO THE SELECTED CREWS
                  </button>
                ) : null}
                <button
                  type="button"
                  data-testid="sync-current-team"
                  className="min-h-11 rounded-lg border border-slate-300 px-3 font-semibold"
                  onClick={() => {
                    pendingSubmit.current = true;
                    setShowSync(false);
                    setSyncScope("CURRENT");
                  }}
                >
                  THIS CREW ONLY
                </button>
                <button
                  type="button"
                  className="min-h-11 rounded-lg px-3 font-semibold text-slate-600"
                  onClick={() => setShowSync(false)}
                >
                  CANCEL
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Pulsante rosso che apre il pannello (non salva da solo). */
export function CambiaPlanningTrigger({
  projectId,
  projectCode,
  teams,
  current,
  canOverride = false,
  initialStartDate,
  initialEndDate,
  initialTeamId,
  className,
  onSuccess,
  assignmentId,
  targetType = "MAIN_ASSIGNMENT",
  targetId,
  buttonLabel,
  compact = false,
  siblingAllocations,
}: {
  projectId: string;
  projectCode: string;
  teams: CambiaPlanningTeam[];
  current: CambiaPlanningCurrent;
  canOverride?: boolean;
  initialStartDate?: string;
  initialEndDate?: string;
  initialTeamId?: string;
  className?: string;
  onSuccess?: () => void;
  assignmentId?: string | null;
  targetType?: PlanningEntityType;
  targetId?: string | null;
  buttonLabel?: string;
  /** Variante compatta: solo Work Card MAIN. Non usata da Ritorno/Snag/DnD/commessa. */
  compact?: boolean;
  siblingAllocations?: Array<{
    id: string;
    teamCode: string;
    teamName: string;
    supplierName?: string | null;
  }>;
}) {
  const [open, setOpen] = useState(false);
  const secondary = isSecondaryPlanningEntity(targetType);
  if (!current.teamId || !current.startDate) {
    return (
      <p className="text-xs text-slate-600">
        Nessuna pianificazione ufficiale da modificare.
      </p>
    );
  }
  return (
    <>
      <button
        type="button"
        data-testid="cambia-planning-open"
        data-target-type={targetType}
        data-compact={compact ? "1" : "0"}
        className={cn(
          compact
            ? "inline-flex min-h-8 shrink-0 items-center rounded-md border border-rose-700 bg-rose-600 px-2.5 text-xs font-semibold text-white hover:bg-rose-700"
            : "min-h-11 rounded-lg border-2 border-rose-700 bg-rose-600 px-3 font-bold text-white shadow-sm hover:bg-rose-700",
          className,
        )}
        onClick={() => setOpen(true)}
      >
        {buttonLabel ??
          (secondary ? "CHANGE PLANNING — INTERVENTION" : "CHANGE PLANNING")}
      </button>
      <CambiaPlanningPanel
        open={open}
        onClose={() => setOpen(false)}
        projectId={projectId}
        projectCode={projectCode}
        teams={teams}
        current={current}
        canOverride={canOverride}
        initialStartDate={initialStartDate}
        initialEndDate={initialEndDate}
        initialTeamId={initialTeamId}
        onSuccess={onSuccess}
        assignmentId={assignmentId}
        targetType={targetType}
        targetId={targetId}
        siblingAllocations={secondary ? [] : siblingAllocations}
      />
    </>
  );
}
