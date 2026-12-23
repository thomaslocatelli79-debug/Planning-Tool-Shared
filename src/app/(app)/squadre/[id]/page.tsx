import Link from "next/link";
import { notFound } from "next/navigation";
import { addDays } from "date-fns";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { isInstallerRole } from "@/lib/domain/enums";
import { can, canSeeTeam } from "@/lib/domain/permissions";
import { asAvailabilityStatus, asMacroArea } from "@/lib/domain/coerce";
import {
  AVAILABILITY_STATUS_LABELS,
  AVAILABILITY_STATUS_TONES,
  MACRO_AREA_LABELS,
} from "@/lib/domain/labels";
import { listLabel } from "@/lib/utils/list";
import {
  Badge,
  Breadcrumb,
  ButtonLink,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  InfoRow,
  PageHeader,
} from "@/components/ui";
import { TeamForm } from "@/components/domain/team-form";
import { formatTeamIdentity } from "@/lib/domain/team-identity";
import { formatDay, formatRange, toDay } from "@/lib/utils/dates";

export default async function TeamDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("squadre.visualizza");
  const { id } = await params;

  const team = await prisma.team.findFirst({
    where: { id, deletedAt: null },
    include: {
      supplier: { select: { id: true, name: true } },
      availabilities: {
        where: { deletedAt: null, endDate: { gte: addDays(toDay(new Date()), -14) } },
        orderBy: { startDate: "asc" },
      },
      assignments: {
        where: { deletedAt: null, status: "ATTIVA" },
        include: {
          project: {
            select: { id: true, code: true, customerName: true, city: true, province: true },
          },
        },
        orderBy: { startDate: "asc" },
      },
    },
  });

  if (!team) notFound();
  if (
    !canSeeTeam(
      { id: user.id, role: user.role, supplierId: user.supplierId },
      team,
    )
  ) {
    notFound();
  }

  const canManage = can(user.role, "squadre.gestisci");
  const suppliers = await prisma.supplier.findMany({
    where: {
      deletedAt: null,
      ...(isInstallerRole(user.role) && user.supplierId
        ? { id: user.supplierId }
        : {}),
    },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  return (
    <>
      <PageHeader
        title={formatTeamIdentity({
          supplierName: team.supplier.name,
          teamName: team.name,
          teamCode: team.code,
        })}
        description={`Lead ${team.leadName}`}
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "Dashboard", href: "/dashboard" },
              { label: "Crews", href: "/squadre" },
              { label: team.supplier.name },
            ]}
          />
        }
        actions={
          <>
            <ButtonLink href={`/calendario?vista=squadra&squadra=${team.id}`} variant="secondario">
              View in the calendar
            </ButtonLink>
            <ButtonLink href="/disponibilita" variant="secondario">
              Update availability
            </ButtonLink>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Crew details"
            action={
              <Badge tone={team.isActive ? "verde" : "grigio"}>
                {team.isActive ? "Active" : "Inactive"}
              </Badge>
            }
          />
          <CardBody>
            <dl className="divide-y divide-slate-100">
              <InfoRow label="Supplier">{team.supplier.name}</InfoRow>
              <InfoRow label="Operating base">
                {team.baseCity} ({team.province}) - {team.region}
              </InfoRow>
              <InfoRow label="Macro area">
                {MACRO_AREA_LABELS[asMacroArea(team.macroArea)]}
              </InfoRow>
              <InfoRow label="Usual technicians">{team.defaultTechnicians}</InfoRow>
              <InfoRow label="Phone">{team.phone ?? "-"}</InfoRow>
              <InfoRow label="Skills">{listLabel(team.skills)}</InfoRow>
              <InfoRow label="Product types">{listLabel(team.productTypes)}</InfoRow>
              {team.notes ? <InfoRow label="Notes">{team.notes}</InfoRow> : null}
              {!team.isActive && team.deactivationReason ? (
                <InfoRow label="Deactivation reason">
                  {team.deactivationReason}
                </InfoRow>
              ) : null}
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Planned activities"
            description="Active assignments for this crew."
          />
          <CardBody>
            {team.assignments.length === 0 ? (
              <EmptyState title="No planned activities" />
            ) : (
              <ul className="space-y-2">
                {team.assignments.map((assignment) => (
                  <li
                    key={assignment.id}
                    className="rounded-lg border border-slate-200 p-2 text-sm"
                  >
                    <Link
                      href={`/commesse/${assignment.project.id}`}
                      className="font-semibold text-brand-700 underline"
                    >
                      {assignment.project.code}
                    </Link>{" "}
                    - {assignment.project.customerName}
                    <p className="text-slate-700">
                      {formatRange(assignment.startDate, assignment.endDate)} -{" "}
                      {assignment.project.city} ({assignment.project.province})
                    </p>
                    <p className="text-xs text-slate-500">
                      {assignment.durationDays} days, {assignment.technicians} technicians
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Declared availability"
            description="The last two weeks and the future period."
          />
          <CardBody>
            {team.availabilities.length === 0 ? (
              <EmptyState
                title="No availability declared"
                description="Without a declaration, the suggestion engine uses the usual technicians."
              />
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {team.availabilities.map((row) => {
                  const status = asAvailabilityStatus(row.status);
                  return (
                    <li
                      key={row.id}
                      className="rounded-lg border border-slate-200 p-2 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-slate-900">
                          {row.weekKey ?? formatDay(row.startDate)}
                        </p>
                        <Badge tone={AVAILABILITY_STATUS_TONES[status]}>
                          {AVAILABILITY_STATUS_LABELS[status]}
                        </Badge>
                      </div>
                      <p className="text-slate-700">
                        {formatRange(row.startDate, row.endDate)} - {row.technicians}{" "}
                        technicians
                      </p>
                      {row.preferredArea ? (
                        <p className="text-xs text-slate-600">
                          Expected area: {row.preferredArea}
                        </p>
                      ) : null}
                      {row.returnDate ? (
                        <p className="text-xs text-slate-600">
                          Expected return: {formatDay(row.returnDate)}
                        </p>
                      ) : null}
                      {row.reason ? (
                        <p className="text-xs text-slate-600">{row.reason}</p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardBody>
        </Card>

        {canManage ? (
          <Card className="lg:col-span-2">
            <CardHeader
              title="Edit crew"
              description="Deactivating a crew keeps the full history."
            />
            <CardBody className="py-5">
              <TeamForm
                mode="modifica"
                suppliers={suppliers}
                values={{
                  id: team.id,
                  code: team.code,
                  name: team.name,
                  supplierId: team.supplierId,
                  defaultTechnicians: team.defaultTechnicians,
                  leadName: team.leadName,
                  phone: team.phone,
                  baseCity: team.baseCity,
                  province: team.province,
                  region: team.region,
                  macroArea: team.macroArea,
                  skills: team.skills,
                  productTypes: team.productTypes,
                  notes: team.notes,
                  isActive: team.isActive,
                  deactivationReason: team.deactivationReason,
                }}
              />
            </CardBody>
          </Card>
        ) : null}
      </div>
    </>
  );
}
