import Link from "next/link";
import {
  AlertTriangle,
  CalendarCheck,
  Handshake,
  ShieldAlert,
  Users,
} from "lucide-react";
import { requireReadyUser } from "@/lib/auth/guard";
import { isInstallerRole } from "@/lib/domain/enums";
import {
  loadInstallerDashboard,
  loadOperationsDashboard,
} from "@/lib/services/dashboard";
import {
  ButtonLink,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  PageHeader,
  Panel,
  ProgressBar,
  StatItem,
  TableWrapper,
  Td,
  Th,
} from "@/components/ui";
import {
  GreenLightBadge,
  ProjectStatusBadge,
  ReadinessBadge,
} from "@/components/domain/status-badges";
import { formatRange } from "@/lib/utils/dates";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireReadyUser();

  if (isInstallerRole(user.role)) {
    return <InstallerDashboard />;
  }
  return <OperationsDashboard />;
}

async function OperationsDashboard() {
  const user = await requireReadyUser();
  const data = await loadOperationsDashboard(user);

  const attention =
    data.blocked + data.conflicts.length + data.counterProposals.length + data.openIssues;

  return (
    <>
      <PageHeader
        title={`Hello, ${user.fullName.split(" ")[0]}`}
        description="Items that need attention first, then the overall picture."
        actions={
          <>
            <ButtonLink href="/commesse/nuova" size="grande">
              New Project
            </ButtonLink>
            <ButtonLink href="/calendario" variant="secondario" size="grande">
              Open calendar
            </ButtonLink>
          </>
        }
      />

      {attention === 0 ? (
        <Panel
          tone="verde"
          title="Nothing needs attention"
          icon={<CalendarCheck className="size-5" />}
          className="mb-5"
        >
          There are no blocks, conflicts or counterproposals waiting.
        </Panel>
      ) : null}

      {/* Richiede attenzione */}
      <section className="mb-6">
        <h2 className="mb-3">Needs attention</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatItem
            label="Blocked activities"
            value={data.blocked}
            tone={data.blocked > 0 ? "rosso" : "verde"}
            hint="Readiness with blocking items"
            href="/commesse?vista=bloccate"
          />
          <StatItem
            label="Crew conflicts"
            value={data.conflicts.length}
            tone={data.conflicts.length > 0 ? "rosso" : "verde"}
            hint="Overlaps detected"
            href="/calendario"
          />
          <StatItem
            label="Counterproposals to review"
            value={data.counterProposals.length}
            tone={data.counterProposals.length > 0 ? "giallo" : "verde"}
            href="/proposte"
          />
          <StatItem
            label="Open issues"
            value={data.openIssues}
            tone={data.openIssues > 0 ? "giallo" : "verde"}
            href="/problemi"
          />
        </div>
      </section>

      {data.conflicts.length > 0 ? (
        <Card className="mb-6">
          <CardHeader
            title="Overlaps to resolve"
            description="The same crew is assigned to two projects in the same period."
            icon={<ShieldAlert className="size-5 text-rose-600" />}
          />
          <CardBody className="space-y-2">
            {data.conflicts.slice(0, 6).map((conflict, index) => (
              <div
                key={`${conflict.teamCode}-${conflict.firstCode}-${conflict.secondCode}-${index}`}
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm"
              >
                <p className="font-semibold text-rose-900">
                  {conflict.teamCode} - {conflict.teamName}
                </p>
                <p className="text-rose-800">
                  {conflict.firstCode} ({conflict.firstCity}) and {conflict.secondCode} (
                  {conflict.secondCity}) overlap.
                </p>
              </div>
            ))}
          </CardBody>
        </Card>
      ) : null}

      {/* Quadro generale */}
      <section className="mb-6">
        <h2 className="mb-3">Overview</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatItem label="Activities today" value={data.todayList.length} tone="blu" />
          <StatItem
            label="Activities this week"
            value={data.weekCount}
            tone="blu"
            href="/commesse?vista=questa-settimana"
          />
          <StatItem
            label="Without a crew"
            value={data.withoutTeam}
            tone={data.withoutTeam > 0 ? "giallo" : "verde"}
            href="/commesse?vista=da-pianificare"
          />
          <StatItem
            label="Not confirmed"
            value={data.notConfirmed}
            tone={data.notConfirmed > 0 ? "giallo" : "verde"}
          />
          <StatItem
            label="To verify before execution"
            value={data.withoutGreenLight}
            tone={data.withoutGreenLight > 0 ? "giallo" : "verde"}
            href="/commesse?vista=senza-green-light"
          />
          <StatItem
            label="Critical projects"
            value={data.criticalProjects}
            tone={data.criticalProjects > 0 ? "rosso" : "verde"}
          />
          <StatItem
            label="Crews available"
            value={`${data.teamsAvailable} of ${data.teamsTotal}`}
            tone="verde"
            hint={`${data.teamsBusy} busy, ${data.teamsUnavailable} unavailable`}
            href="/disponibilita"
          />
          <StatItem
            label="Changes in the last 24 hours"
            value={data.recentChanges}
            tone="grigio"
            href="/audit"
          />
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Today's activities"
            description="What is in progress now."
            icon={<CalendarCheck className="size-5 text-brand-600" />}
          />
          <CardBody>
            {data.todayList.length === 0 ? (
              <EmptyState
                title="No activities planned for today"
                description="Activities appear here on the day they start."
              />
            ) : (
              <ul className="space-y-2">
                {data.todayList.map((project) => (
                  <li key={project.id}>
                    <Link
                      href={`/commesse/${project.id}`}
                      className="block rounded-lg border border-slate-200 px-3 py-2 hover:border-brand-600 hover:bg-brand-50"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-slate-900">
                          {project.code} - {project.customerName}
                        </p>
                        <GreenLightBadge greenLight={project.greenLight} />
                      </div>
                      <p className="mt-0.5 text-sm text-slate-600">
                        {project.city}
                        {project.assignedTeam
                          ? ` - ${project.assignedTeam.code} ${project.assignedTeam.name}`
                          : " - crew to assign"}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <ProjectStatusBadge status={project.status} />
                        <ReadinessBadge
                          percent={project.readinessPercent}
                          blocking={project.blockingCount}
                        />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Counterproposals to review"
            description="The installer proposed different dates or crews."
            icon={<Handshake className="size-5 text-amber-600" />}
            action={<ButtonLink href="/proposte" variant="secondario" size="piccolo">View all</ButtonLink>}
          />
          <CardBody>
            {data.counterProposals.length === 0 ? (
              <EmptyState title="No counterproposals waiting" />
            ) : (
              <ul className="space-y-2">
                {data.counterProposals.map((proposal) => (
                  <li key={proposal.id}>
                    <Link
                      href={`/commesse/${proposal.project.id}?sezione=pianificazione`}
                      className="block rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 hover:border-amber-400"
                    >
                      <p className="font-semibold text-amber-950">
                        {proposal.project.code} - {proposal.project.customerName}
                      </p>
                      <p className="text-sm text-amber-900">
                        {formatRange(proposal.startDate, proposal.endDate)}
                        {proposal.team ? ` - ${proposal.team.code}` : ""}
                      </p>
                      {proposal.motivation ? (
                        <p className="mt-1 text-xs text-amber-800">
                          Reason: {proposal.motivation}
                        </p>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Weekly load"
            description="Activities planned over the next six weeks."
          />
          <CardBody>
            <TableWrapper caption="Weekly load">
                <thead>
                  <tr>
                    <Th>Week</Th>
                    <Th>Period</Th>
                    <Th>Activities</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.weeklyLoad.map((week) => (
                    <tr key={week.key}>
                      <Td className="font-semibold">{week.label}</Td>
                      <Td className="text-slate-600">{week.rangeLabel}</Td>
                      <Td>{week.activities}</Td>
                    </tr>
                  ))}
                </tbody>
            </TableWrapper>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Crew utilisation"
            description="Days booked over the next six weeks."
            icon={<Users className="size-5 text-brand-600" />}
          />
          <CardBody className="space-y-3">
            {data.saturation.length === 0 ? (
              <EmptyState title="No active crews" />
            ) : (
              data.saturation.map((team) => (
                <ProgressBar
                  key={team.teamId}
                  label={`${team.code} - ${team.name} (${team.days} of ${team.capacity} days)`}
                  value={team.percent}
                  tone={
                    team.percent > 95 ? "rosso" : team.percent > 70 ? "giallo" : "verde"
                  }
                />
              ))
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}

async function InstallerDashboard() {
  const user = await requireReadyUser();
  const data = await loadInstallerDashboard(user);

  return (
    <>
      <PageHeader
        title="Your activities"
        description="Respond to requests, update crews and report issues."
        actions={
          <ButtonLink href="/disponibilita" size="grande">
            Update availability
          </ButtonLink>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatItem
          label="Requests to review"
          value={data.proposals.length}
          tone={data.proposals.length > 0 ? "giallo" : "verde"}
        />
        <StatItem label="Confirmed plans" value={data.confirmed} tone="verde" />
        <StatItem
          label="Open issues"
          value={data.openIssues}
          tone={data.openIssues > 0 ? "rosso" : "verde"}
          href="/problemi"
        />
        <StatItem
          label="Crews to update"
          value={`${data.teamsToUpdate.length} of ${data.teamsTotal}`}
          tone={data.teamsToUpdate.length > 0 ? "giallo" : "verde"}
          href="/disponibilita"
        />
      </div>

      <Card className="mb-5">
        <CardHeader
          title="Company requests"
          description="Accept, propose different dates, or report an issue."
          icon={<Handshake className="size-5 text-amber-600" />}
        />
        <CardBody>
          {data.proposals.length === 0 ? (
            <EmptyState
              title="No requests waiting"
              description="When the company proposes a period, it appears here."
            />
          ) : (
            <ul className="space-y-3">
              {data.proposals.map((proposal) => (
                <li
                  key={proposal.id}
                  className="rounded-lg border-2 border-amber-300 bg-amber-50 p-3"
                >
                  <p className="text-base font-bold text-amber-950">
                    {proposal.project.code} - {proposal.project.customerName}
                  </p>
                  <p className="text-sm text-amber-900">
                    {proposal.project.city} ({proposal.project.province}) -{" "}
                    {formatRange(proposal.startDate, proposal.endDate)}
                  </p>
                  <p className="mt-1 text-sm text-amber-900">
                    Requested duration: {proposal.durationDays ?? "-"} days
                    {proposal.technicians ? ` - ${proposal.technicians} technicians` : ""}
                  </p>
                  <div className="mt-3">
                    <ButtonLink
                      href={`/commesse/${proposal.project.id}?sezione=pianificazione`}
                      size="grande"
                    >
                      Open and respond
                    </ButtonLink>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Today's activities" />
          <CardBody>
            {data.todayList.length === 0 ? (
              <EmptyState title="No activities today" />
            ) : (
              <ul className="space-y-2">
                {data.todayList.map((project) => (
                  <li key={project.id}>
                    <Link
                      href={`/commesse/${project.id}`}
                      className="block rounded-lg border border-slate-200 px-3 py-2 hover:border-brand-600 hover:bg-brand-50"
                    >
                      <p className="font-semibold">
                        {project.code} - {project.customerName}
                      </p>
                      <p className="text-sm text-slate-600">
                        {project.city}
                        {project.assignedTeam ? ` - ${project.assignedTeam.code}` : ""}
                      </p>
                      <div className="mt-1">
                        <GreenLightBadge greenLight={project.greenLight} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Next two weeks"
            description="Upcoming projects assigned to your crews."
            icon={<AlertTriangle className="size-5 text-amber-600" />}
          />
          <CardBody>
            {data.upcoming.length === 0 ? (
              <EmptyState title="No activities in the next two weeks" />
            ) : (
              <ul className="space-y-2">
                {data.upcoming.map((project) => (
                  <li key={project.id}>
                    <Link
                      href={`/commesse/${project.id}`}
                      className="block rounded-lg border border-slate-200 px-3 py-2 hover:border-brand-600 hover:bg-brand-50"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold">
                          {project.code} - {project.customerName}
                        </p>
                        <GreenLightBadge greenLight={project.greenLight} />
                      </div>
                      <p className="text-sm text-slate-600">
                        {formatRange(project.plannedStart, project.plannedEnd)} -{" "}
                        {project.city} ({project.province})
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <ReadinessBadge
                          percent={project.readinessPercent}
                          blocking={project.blockingCount}
                        />
                        {project.assignedTeam ? (
                          <span className="text-xs font-semibold text-slate-600">
                            {project.assignedTeam.code} - {project.durationDays ?? "-"}{" "}
                            days, {project.technicians ?? "-"} technicians
                          </span>
                        ) : null}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
