/**
 * Scheda "Pianificazione": stato attuale, controlli automatici, storico delle
 * revisioni e le azioni ammesse per il ruolo di chi guarda.
 */
import { CalendarCheck2 } from "lucide-react";
import type { Check } from "@/lib/domain/conflicts";
import type { Role } from "@/lib/domain/enums";
import { isInstallerRole } from "@/lib/domain/enums";
import { can } from "@/lib/domain/permissions";
import {
  PROPOSAL_KIND_LABELS,
  PROPOSAL_STATUS_LABELS,
  PROPOSAL_STATUS_TONES,
} from "@/lib/domain/labels";
import { asProposalKind, asProposalStatus } from "@/lib/domain/coerce";
import type { ProjectDetail, ProjectEvaluation } from "@/lib/services/project-context";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  InfoRow,
  Panel,
} from "@/components/ui";
import { CheckList } from "@/components/domain/check-list";
import {
  ActivityPanel,
  ConfirmPlanningBox,
  CounterProposalEvaluation,
  ForcePlanningBox,
} from "@/components/domain/planning-actions";
import {
  PlanningComposer,
  type SuggestionView,
} from "@/components/domain/planning-composer";
import { PlanningStatusBadge } from "@/components/domain/status-badges";
import { formatDateTime, formatRange, toDateInputValue } from "@/lib/utils/dates";

type TeamOption = { id: string; code: string; name: string; baseCity: string };

export function PlanningPanel({
  project,
  evaluation,
  checks,
  suggestions,
  teams,
  installerTeams: _installerTeams,
  role,
  defaults,
}: {
  project: ProjectDetail;
  evaluation: ProjectEvaluation;
  checks: Check[];
  suggestions: SuggestionView[];
  teams: TeamOption[];
  installerTeams: TeamOption[];
  role: Role;
  defaults: { technicians: number; durationDays: number };
}) {
  const activeAssignment = project.assignments.find(
    (assignment) => assignment.status === "ATTIVA",
  );

  const pendingProposal = project.proposals.find(
    (proposal) => proposal.status === "IN_ATTESA" && proposal.kind === "PROPOSTA",
  );
  const pendingCounter = project.proposals.find(
    (proposal) => proposal.status === "IN_ATTESA" && proposal.kind === "CONTROPROPOSTA",
  );

  const isInstaller = isInstallerRole(role);
  const canPropose = can(role, "proposta.invia");
  const canAssign = can(role, "pianificazione.assegna_squadra");
  const canOverride = can(role, "override.conflitti");
  const canEvaluate = can(role, "proposta.valuta");
  const canForce = can(role, "force_planning.esegui");
  const canUpdateProgress = can(role, "avanzamento.aggiorna");

  const alreadyConfirmed = activeAssignment?.confirmedByCompany ?? false;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="Current planning"
          description="Crew, period and planning status."
          icon={<CalendarCheck2 className="size-5 text-brand-600" aria-hidden="true" />}
          action={<PlanningStatusBadge status={project.planningStatus} />}
        />
        <CardBody>
          {activeAssignment ? (
            <dl className="divide-y divide-slate-100">
              <InfoRow label="Crew">
                {activeAssignment.team.code} - {activeAssignment.team.name}
              </InfoRow>
              <InfoRow label="Period">
                {formatRange(activeAssignment.startDate, activeAssignment.endDate)}
              </InfoRow>
              <InfoRow label="Duration and technicians">
                {activeAssignment.durationDays} days, {activeAssignment.technicians}{" "}
                technicians
              </InfoRow>
              <InfoRow label="Company confirmation">
                <Badge tone={activeAssignment.confirmedByCompany ? "verde" : "giallo"}>
                  {activeAssignment.confirmedByCompany
                    ? "Official planning confirmed"
                    : "Awaiting company confirmation"}
                </Badge>
              </InfoRow>
              {activeAssignment.note ? (
                <InfoRow label="Nota">{activeAssignment.note}</InfoRow>
              ) : null}
            </dl>
          ) : (
            <EmptyState
              title="No active planning"
              description="Prepare a proposal with a crew and a period to start the flow."
            />
          )}
        </CardBody>
      </Card>

      {activeAssignment ? (
        <Card>
          <CardHeader
            title="Automatic checks"
            description="Deterministic checks on the current planning."
          />
          <CardBody className="space-y-3">
            <CheckList checks={checks} />
            {!isInstaller ? (
              <ConfirmPlanningBox
                projectId={project.id}
                side="AZIENDA"
                alreadyConfirmed={alreadyConfirmed}
              />
            ) : (
              <Panel tone="blu" title="Consultation">
                No confirmation is required. If the dates do not work, open the
                sheet from Planning and send a change request.
              </Panel>
            )}
          </CardBody>
        </Card>
      ) : null}

      {isInstaller ? (
        <Panel tone="blu" title="Installer consultation">
          No confirmation is required. Open the sheet from Planning: it is
          read-only except for chat and &quot;Propose a change&quot; (proposed date).
        </Panel>
      ) : null}

      {!isInstaller && pendingCounter && canEvaluate ? (
        <CounterProposalEvaluation
          projectId={project.id}
          proposal={{
            id: pendingCounter.id,
            label: `${PROPOSAL_KIND_LABELS[asProposalKind(pendingCounter.kind)]} ${pendingCounter.revisionNumber}`,
            startLabel: formatRange(pendingCounter.startDate, pendingCounter.startDate),
            endLabel: formatRange(pendingCounter.endDate, pendingCounter.endDate),
            teamLabel: pendingCounter.team
              ? `${pendingCounter.team.code} - ${pendingCounter.team.name}`
              : "Crew not specified",
            technicians: pendingCounter.technicians,
            durationDays: pendingCounter.durationDays,
            motivation: pendingCounter.motivation,
            author: pendingCounter.createdBy?.fullName ?? "Installer",
            startDate: toDateInputValue(pendingCounter.startDate),
            teamId: pendingCounter.teamId,
          }}
        />
      ) : null}

      {!isInstaller && pendingProposal ? (
        <Panel tone="blu" title="Active preplanning">
          {`${PROPOSAL_KIND_LABELS[asProposalKind(pendingProposal.kind)]} ${pendingProposal.revisionNumber} of ${formatDateTime(pendingProposal.createdAt)}. Capacity reserved: no Installer confirmation is required.`}
        </Panel>
      ) : null}

      {!isInstaller && (canPropose || canAssign) ? (
        <PlanningComposer
          projectId={project.id}
          assignmentVersion={activeAssignment?.version ?? null}
          teams={teams}
          suggestions={suggestions}
          canPropose={canPropose}
          canAssign={canAssign}
          canOverride={canOverride}
          defaults={{
            teamId: project.assignedTeamId ?? "",
            startDate: project.plannedStart,
            endDate: project.plannedEnd,
            technicians: defaults.technicians,
            durationDays: defaults.durationDays,
          }}
        />
      ) : null}

      <ForcePlanningBox
        projectId={project.id}
        forced={Boolean(project.greenLightForced)}
        forcedReason={project.greenLightReason}
        canForce={canForce}
        enabled={false}
        warnings={evaluation.evaluation.missing.map((item) => item.label)}
      />

      {(canUpdateProgress || can(role, "pianificazione.modifica")) && activeAssignment ? (
        <ActivityPanel
          projectId={project.id}
          canUpdate={canUpdateProgress}
          canComplete={canUpdateProgress}
          defaults={{
            technicians: activeAssignment.technicians,
            durationDays: activeAssignment.durationDays,
            endDate: activeAssignment.endDate,
          }}
        />
      ) : null}

      <Card>
        <CardHeader
          title="Proposal and revision history"
          description="No previous value is deleted."
        />
        <CardBody>
          {project.proposals.length === 0 ? (
            <EmptyState title="No proposal recorded" />
          ) : (
            <ul className="space-y-3">
              {project.proposals.map((proposal) => {
                const kind = asProposalKind(proposal.kind);
                const status = asProposalStatus(proposal.status);
                return (
                  <li
                    key={proposal.id}
                    className="rounded-lg border border-slate-200 bg-white p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-semibold text-slate-900">
                        {PROPOSAL_KIND_LABELS[kind]} {proposal.revisionNumber}
                      </p>
                      <Badge tone={PROPOSAL_STATUS_TONES[status]}>
                        {PROPOSAL_STATUS_LABELS[status]}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-slate-700">
                      {formatRange(proposal.startDate, proposal.endDate)}
                      {proposal.team ? ` - crew ${proposal.team.code}` : ""}
                      {proposal.technicians ? ` - ${proposal.technicians} technicians` : ""}
                      {proposal.durationDays ? ` - ${proposal.durationDays} days` : ""}
                    </p>
                    {proposal.motivation ? (
                      <p className="mt-1 text-sm text-slate-700">
                        Reason: {proposal.motivation}
                      </p>
                    ) : null}
                    {proposal.note ? (
                      <p className="mt-1 text-sm text-slate-700">Note: {proposal.note}</p>
                    ) : null}
                    {proposal.responseNote ? (
                      <p className="mt-1 text-sm text-slate-700">
                        Reply: {proposal.responseNote}
                      </p>
                    ) : null}
                    <p className="mt-1 text-xs text-slate-500">
                      Created on {formatDateTime(proposal.createdAt)}
                      {proposal.createdBy ? ` by ${proposal.createdBy.fullName}` : ""}
                      {proposal.respondedAt
                        ? ` - replied on ${formatDateTime(proposal.respondedAt)}`
                        : ""}
                      {proposal.respondedBy ? ` by ${proposal.respondedBy.fullName}` : ""}
                    </p>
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
