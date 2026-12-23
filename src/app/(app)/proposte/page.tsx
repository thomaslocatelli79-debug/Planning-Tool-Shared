import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { isInstallerRole } from "@/lib/domain/enums";
import { projectScopeFilter } from "@/lib/domain/permissions";
import {
  PROPOSAL_KIND_LABELS,
  PROPOSAL_STATUS_LABELS,
  PROPOSAL_STATUS_TONES,
} from "@/lib/domain/labels";
import { asProposalKind, asProposalStatus } from "@/lib/domain/coerce";
import {
  Badge,
  Breadcrumb,
  ButtonLink,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  PageHeader,
} from "@/components/ui";
import { formatDateTime, formatRange } from "@/lib/utils/dates";

export const metadata = { title: "Proposals" };

export default async function ProposalsPage() {
  const user = await requirePermission("commesse.visualizza");
  const scope = projectScopeFilter({
    id: user.id,
    role: user.role,
    supplierId: user.supplierId,
  });

  const isInstaller = isInstallerRole(user.role);

  const proposals = await prisma.planningProposal.findMany({
    where: {
      deletedAt: null,
      project: {
        deletedAt: null,
        ...(scope.supplierId ? { supplierId: scope.supplierId } : {}),
      },
    },
    include: {
      project: {
        select: {
          id: true,
          code: true,
          customerName: true,
          city: true,
          province: true,
          priority: true,
        },
      },
      team: { select: { code: true, name: true } },
      createdBy: { select: { fullName: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const waiting = proposals.filter((proposal) => proposal.status === "IN_ATTESA");
  const toDecide = waiting.filter((proposal) =>
    isInstaller ? proposal.kind === "PROPOSTA" : proposal.kind === "CONTROPROPOSTA",
  );
  const waitingOthers = waiting.filter((proposal) => !toDecide.includes(proposal));
  const history = proposals.filter((proposal) => proposal.status !== "IN_ATTESA");

  function renderList(
    rows: typeof proposals,
    emptyTitle: string,
    highlight = false,
  ) {
    if (rows.length === 0) return <EmptyState title={emptyTitle} />;
    return (
      <ul className="space-y-3">
        {rows.map((proposal) => {
          const kind = asProposalKind(proposal.kind);
          const status = asProposalStatus(proposal.status);
          return (
            <li
              key={proposal.id}
              className={`rounded-xl border bg-white p-3 ${
                highlight ? "border-brand-300 ring-1 ring-brand-100" : "border-slate-200"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">
                    {PROPOSAL_KIND_LABELS[kind]} {proposal.revisionNumber} -{" "}
                    <Link
                      href={`/commesse/${proposal.project.id}?sezione=pianificazione`}
                      className="text-brand-700 underline"
                    >
                      {proposal.project.code}
                    </Link>
                  </p>
                  <p className="text-sm text-slate-700">
                    {proposal.project.customerName} - {proposal.project.city} (
                    {proposal.project.province})
                  </p>
                  <p className="text-sm text-slate-700">
                    {formatRange(proposal.startDate, proposal.endDate)}
                    {proposal.team ? ` - crew ${proposal.team.code}` : ""}
                    {proposal.technicians ? ` - ${proposal.technicians} technicians` : ""}
                    {proposal.durationDays ? ` - ${proposal.durationDays} days` : ""}
                  </p>
                  {proposal.motivation ? (
                    <p className="text-sm text-slate-700">
                      Reason: {proposal.motivation}
                    </p>
                  ) : null}
                  <p className="mt-1 text-xs text-slate-500">
                    Sent on {formatDateTime(proposal.createdAt)}
                    {proposal.createdBy ? ` by ${proposal.createdBy.fullName}` : ""}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Badge tone={PROPOSAL_STATUS_TONES[status]}>
                    {PROPOSAL_STATUS_LABELS[status]}
                  </Badge>
                  <ButtonLink
                    href={`/commesse/${proposal.project.id}?sezione=pianificazione`}
                    size="piccolo"
                    variant={highlight ? "primario" : "secondario"}
                  >
                    {highlight ? "Reply" : "Open project"}
                  </ButtonLink>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <>
      <PageHeader
        title="Proposals and counterproposals"
        description={
          isInstaller
            ? "Company requests to accept or counter are listed here."
            : "Installer counterproposals to review are listed here."
        }
        breadcrumb={
          <Breadcrumb
            items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Proposals" }]}
          />
        }
      />

      <div className="space-y-4">
        <Card>
          <CardHeader
            title="Decide now"
            description={`${toDecide.length} items need your decision.`}
          />
          <CardBody>{renderList(toDecide, "No decision waiting.", true)}</CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Waiting for the other party"
            description="Proposals sent and not yet resolved."
          />
          <CardBody>{renderList(waitingOthers, "Nothing is waiting.")}</CardBody>
        </Card>

        <Card>
          <CardHeader
            title="History"
            description="Latest proposals closed, accepted, rejected or superseded."
          />
          <CardBody>{renderList(history.slice(0, 30), "No history available.")}</CardBody>
        </Card>
      </div>
    </>
  );
}
