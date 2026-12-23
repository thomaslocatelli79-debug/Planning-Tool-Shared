"use client";

/**
 * Composizione della pianificazione lato Azienda.
 * I suggerimenti compilano il modulo con un clic: gli stessi valori vengono poi
 * usati sia per la proposta all'Installatore sia per l'assegnazione diretta.
 */
import { useState } from "react";
import { Sparkles, Wand2 } from "lucide-react";
import { assignTeamAction, sendProposalAction } from "@/app/actions/planning";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  Field,
  Select,
  TextArea,
  TextInput,
} from "@/components/ui";
import { toDateInputValue } from "@/lib/utils/dates";

export type SuggestionView = {
  teamId: string;
  teamCode: string;
  teamName: string;
  startDate: string;
  endDate: string;
  startLabel: string;
  endLabel: string;
  durationDays: number;
  technicians: number;
  score: number;
  selectable: boolean;
  reasons: string[];
  risks: string[];
  logisticsLabel: string;
  logisticsKmRange: string;
  originMacroArea: string;
  destinationMacroArea: string;
};

type TeamOption = { id: string; code: string; name: string; baseCity: string };

export function PlanningComposer({
  projectId,
  assignmentVersion,
  teams,
  suggestions,
  defaults,
  canPropose,
  canAssign,
  canOverride,
}: {
  projectId: string;
  assignmentVersion: number | null;
  teams: TeamOption[];
  suggestions: SuggestionView[];
  defaults: {
    teamId: string;
    startDate: Date | null;
    endDate: Date | null;
    technicians: number;
    durationDays: number;
  };
  canPropose: boolean;
  canAssign: boolean;
  canOverride: boolean;
}) {
  const [teamId, setTeamId] = useState(defaults.teamId);
  const [startDate, setStartDate] = useState(toDateInputValue(defaults.startDate));
  const [endDate, setEndDate] = useState(toDateInputValue(defaults.endDate));
  const [technicians, setTechnicians] = useState(String(defaults.technicians));
  const [durationDays, setDurationDays] = useState(String(defaults.durationDays));
  const [note, setNote] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);

  function applySuggestion(suggestion: SuggestionView) {
    setTeamId(suggestion.teamId);
    setStartDate(suggestion.startDate);
    setEndDate(suggestion.endDate);
    setTechnicians(String(suggestion.technicians));
    setDurationDays(String(suggestion.durationDays));
    setShowSuggestions(false);
  }

  const sharedFields = (
    <>
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="teamId" value={teamId} />
      <input type="hidden" name="startDate" value={startDate} />
      <input type="hidden" name="endDate" value={endDate} />
      <input type="hidden" name="technicians" value={technicians} />
      <input type="hidden" name="durationDays" value={durationDays} />
      <input type="hidden" name="note" value={note} />
    </>
  );

  return (
    <Card>
      <CardHeader
        title="Prepare the planning"
        description="Choose a crew and a period to preplan (reserve capacity). The installer can consult and can only counterpropose."
        icon={<Wand2 className="size-5 text-brand-600" aria-hidden="true" />}
      />
      <CardBody className="space-y-4">
        <div>
          <button
            type="button"
            onClick={() => setShowSuggestions((value) => !value)}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-brand-300 bg-brand-50 px-4 py-2 text-base font-semibold text-brand-800 hover:bg-brand-100"
            aria-expanded={showSuggestions}
          >
            <Sparkles className="size-5" aria-hidden="true" />
            Suggest planning
          </button>

          {showSuggestions ? (
            suggestions.length === 0 ? (
              <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                No suggestion is available: check that the supplier has active crews
                and that the date window is compatible.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {suggestions.map((suggestion, index) => (
                  <li
                    key={`${suggestion.teamId}-${suggestion.startDate}`}
                    className="rounded-xl border-2 border-slate-200 bg-white p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-bold text-slate-900">
                          {index + 1}. Crew {suggestion.teamCode} - {suggestion.teamName}
                        </p>
                        <p className="text-sm text-slate-700">
                          From {suggestion.startLabel} to {suggestion.endLabel} -{" "}
                          {suggestion.durationDays} days, {suggestion.technicians} technicians
                        </p>
                      </div>
                      <Badge
                        tone={
                          suggestion.score >= 75
                            ? "verde"
                            : suggestion.score >= 55
                              ? "giallo"
                              : "rosso"
                        }
                      >
                        Punteggio {suggestion.score}/100
                      </Badge>
                    </div>

                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm font-semibold text-brand-700">
                        Perche&apos;?
                      </summary>
                      <div className="mt-2 space-y-2 text-sm">
                        {suggestion.reasons.length > 0 ? (
                          <div>
                            <p className="font-semibold text-emerald-800">
                              Motivi a favore
                            </p>
                            <ul className="list-disc pl-5 text-slate-700">
                              {suggestion.reasons.map((reason) => (
                                <li key={reason}>{reason}</li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                        {suggestion.risks.length > 0 ? (
                          <div>
                            <p className="font-semibold text-amber-800">Rischi</p>
                            <ul className="list-disc pl-5 text-slate-700">
                              {suggestion.risks.map((risk) => (
                                <li key={risk}>{risk}</li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                        <p className="text-slate-600">
                          Logistica stimata: {suggestion.logisticsLabel} (
                          {suggestion.logisticsKmRange}). Da{" "}
                          {suggestion.originMacroArea} verso{" "}
                          {suggestion.destinationMacroArea}. Stima indicativa, non
                          calcolata su percorso reale.
                        </p>
                      </div>
                    </details>

                    {suggestion.selectable ? (
                      <button
                        type="button"
                        onClick={() => applySuggestion(suggestion)}
                        className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-base font-semibold text-white hover:bg-brand-700"
                      >
                        Usa questo suggerimento
                      </button>
                    ) : (
                      <p className="mt-3 text-sm font-semibold text-rose-700">
                        Not selectable: readiness is blocked.
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </div>

        <div className="grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Crew" htmlFor="composerTeam" className="lg:col-span-3">
            <Select
              id="composerTeam"
              value={teamId}
              onChange={(event) => setTeamId(event.target.value)}
            >
              <option value="">No crew (date-only proposal)</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.code} - {team.name} ({team.baseCity})
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Start date" htmlFor="composerStart" required>
            <TextInput
              id="composerStart"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </Field>

          <Field label="End date" htmlFor="composerEnd" required>
            <TextInput
              id="composerEnd"
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Technicians" htmlFor="composerTechnicians">
              <TextInput
                id="composerTechnicians"
                type="number"
                min={1}
                value={technicians}
                onChange={(event) => setTechnicians(event.target.value)}
              />
            </Field>
            <Field label="Days" htmlFor="composerDuration">
              <TextInput
                id="composerDuration"
                type="number"
                min={0.5}
                step={0.5}
                value={durationDays}
                onChange={(event) => setDurationDays(event.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Note for the installer"
            htmlFor="composerNote"
            className="sm:col-span-2 lg:col-span-3"
          >
            <TextArea
              id="composerNote"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={150}
              rows={2}
              placeholder="For example: prefer to start on Monday, access from gate 2."
            />
          </Field>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-start">
          {canPropose ? (
            <ActionForm action={sendProposalAction} className="flex-1 space-y-2">
              {sharedFields}
              <SubmitButton size="grande" className="w-full sm:w-auto">
                Preplan (make visible)
              </SubmitButton>
            </ActionForm>
          ) : null}

          {canAssign ? (
            <ActionForm action={assignTeamAction} className="flex-1 space-y-2">
              {sharedFields}
              {assignmentVersion != null ? (
                <input type="hidden" name="expectedVersion" value={assignmentVersion} />
              ) : null}
              {canOverride ? (
                <Field
                  label="Override reason (if there are blocks)"
                  htmlFor="overrideReason"
                >
                  <TextInput id="overrideReason" name="overrideReason" maxLength={300} />
                </Field>
              ) : null}
              <SubmitButton
                variant="secondario"
                size="grande"
                className="w-full sm:w-auto"
              >
                Assign crew and plan
              </SubmitButton>
            </ActionForm>
          ) : null}
        </div>
      </CardBody>
    </Card>
  );
}
