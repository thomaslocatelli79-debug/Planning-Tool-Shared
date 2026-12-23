"use client";

/**
 * Spostamento di una pianificazione dal calendario.
 * Per progetti confermati: preferire CAMBIA PLANNING (causa obbligatoria).
 * Il trascinamento non salva mai da solo.
 */
import { movePlanningAction } from "@/app/actions/planning";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Select, TextInput } from "@/components/ui";
import { CambiaPlanningTrigger } from "@/components/domain/cambia-planning-panel";

export function MovePlanningForm({
  projectId,
  projectCode,
  teams,
  current,
  canOverride,
  preferCambiaPlanning = false,
  customerStatus = null,
  installerConfirmed = false,
  greenLight = false,
  durationDays = null,
  technicians = null,
}: {
  projectId: string;
  projectCode?: string;
  teams: Array<{ id: string; code: string; name: string }>;
  current: { teamId: string; startDate: string; endDate: string };
  canOverride: boolean;
  /** Se true (commessa confermata), mostra CAMBIA PLANNING al posto dello spostamento libero. */
  preferCambiaPlanning?: boolean;
  customerStatus?: string | null;
  installerConfirmed?: boolean;
  greenLight?: boolean;
  durationDays?: number | null;
  technicians?: number | null;
}) {
  if (preferCambiaPlanning && projectCode) {
    const team = teams.find((t) => t.id === current.teamId);
    return (
      <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50/50 p-3">
        <p className="mb-2 text-sm font-semibold text-rose-950">
          For a confirmed project use Change Planning (a cause is required).
        </p>
        <CambiaPlanningTrigger
          projectId={projectId}
          projectCode={projectCode}
          teams={teams}
          canOverride={canOverride}
          initialStartDate={current.startDate}
          initialEndDate={current.endDate}
          initialTeamId={current.teamId}
          current={{
            teamId: current.teamId,
            teamLabel: team ? `${team.code} - ${team.name}` : null,
            startDate: current.startDate,
            endDate: current.endDate,
            durationDays,
            technicians,
            customerStatus,
            installerConfirmed,
            greenLight,
          }}
        />
      </div>
    );
  }

  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-sm font-semibold text-brand-700">
        Move or change crew
      </summary>
      <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
        {projectCode ? (
          <div className="mb-3">
            <CambiaPlanningTrigger
              className="w-full text-sm"
              projectId={projectId}
              projectCode={projectCode}
              teams={teams}
              canOverride={canOverride}
              initialStartDate={current.startDate}
              initialEndDate={current.endDate}
              initialTeamId={current.teamId}
              current={{
                teamId: current.teamId,
                teamLabel:
                  teams.find((t) => t.id === current.teamId)?.code ?? null,
                startDate: current.startDate,
                endDate: current.endDate,
                durationDays,
                technicians,
                customerStatus,
                installerConfirmed,
                greenLight,
              }}
            />
            <p className="mt-2 text-xs text-slate-600">
              Or a quick move (without a catalogued cause):
            </p>
          </div>
        ) : null}
        <ActionForm action={movePlanningAction}>
          <input type="hidden" name="projectId" value={projectId} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Crew" htmlFor={`moveTeam-${projectId}`} required>
              <Select
                id={`moveTeam-${projectId}`}
                name="teamId"
                defaultValue={current.teamId}
              >
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.code} - {team.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Reason for the move" htmlFor={`moveReason-${projectId}`}>
              <TextInput
                id={`moveReason-${projectId}`}
                name="reason"
                maxLength={150}
                placeholder="e.g. civil works slipped"
              />
            </Field>
            <Field label="New start date" htmlFor={`moveStart-${projectId}`} required>
              <TextInput
                id={`moveStart-${projectId}`}
                name="startDate"
                type="date"
                defaultValue={current.startDate}
                required
              />
            </Field>
            <Field label="New end date" htmlFor={`moveEnd-${projectId}`} required>
              <TextInput
                id={`moveEnd-${projectId}`}
                name="endDate"
                type="date"
                defaultValue={current.endDate}
                required
              />
            </Field>
            {canOverride ? (
              <Field
                label="Override reason"
                htmlFor={`moveOverride-${projectId}`}
                hint="Required only if the checks find a block."
                className="sm:col-span-2"
              >
                <TextInput
                  id={`moveOverride-${projectId}`}
                  name="overrideReason"
                  maxLength={300}
                />
              </Field>
            ) : null}
          </div>
          <SubmitButton confirmMessage="Confirm the move? The checks will run again.">
            Confirm move
          </SubmitButton>
        </ActionForm>
      </div>
    </details>
  );
}
