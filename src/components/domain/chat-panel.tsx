/**
 * Chat di commessa: pianificazione attuale (sola lettura) + commenti + cronologia eventi.
 */
import { CalendarCheck2 } from "lucide-react";
import type { ProjectDetail } from "@/lib/services/project-context";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  InfoRow,
} from "@/components/ui";
import { PlanningStatusBadge } from "@/components/domain/status-badges";
import { HistoryPanel } from "@/components/domain/history-panel";
import { formatRange } from "@/lib/utils/dates";

export function ChatPanel({
  project,
  canComment,
}: {
  project: ProjectDetail;
  canComment: boolean;
}) {
  const activeAssignment = project.assignments.find((a) => a.status === "ATTIVA");

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="Current planning"
          description="Reference only. Use Planning to change dates or the crew."
          icon={<CalendarCheck2 className="size-5 text-brand-600" aria-hidden />}
          action={<PlanningStatusBadge status={project.planningStatus} />}
        />
        <CardBody>
          {activeAssignment || project.plannedStart ? (
            <dl className="divide-y divide-slate-100">
              <InfoRow label="Crew">
                {project.assignedTeam
                  ? `${project.assignedTeam.code} - ${project.assignedTeam.name}`
                  : activeAssignment
                    ? `${activeAssignment.team.code} - ${activeAssignment.team.name}`
                    : "To assign"}
              </InfoRow>
              <InfoRow label="Period">
                {formatRange(
                  activeAssignment?.startDate ?? project.plannedStart,
                  activeAssignment?.endDate ?? project.plannedEnd,
                )}
              </InfoRow>
              <InfoRow label="Duration / technicians">
                {(activeAssignment?.durationDays ?? project.durationDays) ?? "—"} days
                {" · "}
                {(activeAssignment?.technicians ?? project.technicians) ?? "—"} technicians
              </InfoRow>
              {activeAssignment ? (
                <InfoRow label="Company status">
                  <Badge tone={activeAssignment.confirmedByCompany ? "verde" : "giallo"}>
                    {activeAssignment.confirmedByCompany
                      ? "Company planning confirmed"
                      : "To confirm on the company side"}
                  </Badge>
                </InfoRow>
              ) : null}
            </dl>
          ) : (
            <EmptyState
              title="No planning yet"
              description="Create a preplanning from the Planning matrix to reserve days and a crew."
            />
          )}
        </CardBody>
      </Card>

      <HistoryPanel project={project} canComment={canComment} />
    </div>
  );
}
