import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { isInstallerRole } from "@/lib/domain/enums";
import { can } from "@/lib/domain/permissions";
import { asMacroArea } from "@/lib/domain/coerce";
import { MACRO_AREA_LABELS } from "@/lib/domain/labels";
import { listLabel } from "@/lib/utils/list";
import {
  Badge,
  Breadcrumb,
  ButtonLink,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  PageHeader,
  TableWrapper,
  Td,
  Th,
} from "@/components/ui";
import { TeamForm } from "@/components/domain/team-form";
import { teamIdentity } from "@/lib/domain/team-identity";

export const metadata = { title: "Crews" };

export default async function TeamsPage({
  searchParams,
}: {
  searchParams: Promise<{ nuova?: string }>;
}) {
  const user = await requirePermission("squadre.visualizza");
  const { nuova } = await searchParams;
  const canManage = can(user.role, "squadre.gestisci");

  const isInstaller = isInstallerRole(user.role);

  const [teams, suppliers] = await Promise.all([
    prisma.team.findMany({
      where: {
        deletedAt: null,
        ...(isInstaller && user.supplierId ? { supplierId: user.supplierId } : {}),
      },
      include: {
        supplier: { select: { name: true } },
        _count: {
          select: {
            assignments: { where: { status: "ATTIVA", deletedAt: null } },
          },
        },
      },
      orderBy: [{ isActive: "desc" }, { code: "asc" }],
    }),
    prisma.supplier.findMany({
      where: {
        deletedAt: null,
        ...(isInstaller && user.supplierId ? { id: user.supplierId } : {}),
      },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const showForm = nuova === "1" && canManage;

  return (
    <>
      <PageHeader
        title="Crews"
        description="Records, skills and current workload of the crews."
        breadcrumb={
          <Breadcrumb
            items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Crews" }]}
          />
        }
        actions={
          <>
            <ButtonLink href="/disponibilita" variant="secondario">
              Weekly availability
            </ButtonLink>
            {canManage ? (
              showForm ? (
                <ButtonLink href="/squadre" variant="secondario">
                  Close form
                </ButtonLink>
              ) : (
                <ButtonLink href="/squadre?nuova=1">
                  {suppliers.length === 0
                    ? "New supplier and crew"
                    : "New crew"}
                </ButtonLink>
              )
            ) : null}
          </>
        }
      />

      {showForm ? (
        <Card className="mb-4">
          <CardHeader
            title={
              suppliers.length === 0
                ? "New supplier and crew"
                : "New crew"
            }
          />
          <CardBody className="py-5">
            <TeamForm
              mode="creazione"
              suppliers={suppliers}
              allowNewSupplier={
                can(user.role, "fornitori.gestisci") || suppliers.length === 0
              }
              values={{
                code: "",
                name: "",
                supplierId: suppliers[0]?.id ?? "__new__",
                defaultTechnicians: 2,
                leadName: "",
                phone: "",
                baseCity: "",
                province: "",
                region: "",
                macroArea: "NORD",
                skills: "",
                productTypes: "",
                notes: "",
                isActive: true,
                deactivationReason: "",
              }}
            />
          </CardBody>
        </Card>
      ) : null}

      {teams.length === 0 ? (
        <EmptyState
          title="No crews on record"
          description={
            suppliers.length === 0
              ? "Create the first supplier together with its crew, then you can plan."
              : "Create the first crew to start planning."
          }
          action={
            canManage ? (
              <ButtonLink href="/squadre?nuova=1">
                {suppliers.length === 0
                  ? "New supplier and crew"
                  : "New crew"}
              </ButtonLink>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardBody className="px-0 py-0">
            <TableWrapper caption="Crew list">
              <thead>
                <tr>
                  <Th>Crew</Th>
                  <Th>Base</Th>
                  <Th>Supplier</Th>
                  <Th align="right">Technicians</Th>
                  <Th>Skills</Th>
                  <Th align="right">Active activities</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {teams.map((team) => (
                  <tr key={team.id} className="hover:bg-slate-50">
                    <Td>
                      <span className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="size-3 shrink-0 rounded-full"
                          style={{ backgroundColor: team.color }}
                        />
                        <Link
                          href={`/squadre/${team.id}`}
                          className="font-semibold text-brand-700 underline"
                        >
                          {teamIdentity({
                            supplierName: team.supplier.name,
                            teamName: team.name,
                            teamCode: team.code,
                          }).primary}
                        </Link>
                      </span>
                      <p className="text-slate-800">
                        {teamIdentity({
                          supplierName: team.supplier.name,
                          teamName: team.name,
                          teamCode: team.code,
                        }).secondary ?? team.name}
                      </p>
                      <p className="text-xs text-slate-400">{team.code}</p>
                      <p className="text-xs text-slate-500">
                        Lead: {team.leadName}
                        {team.phone ? ` - ${team.phone}` : ""}
                      </p>
                    </Td>
                    <Td>
                      {team.baseCity} ({team.province})
                      <p className="text-xs text-slate-500">
                        {MACRO_AREA_LABELS[asMacroArea(team.macroArea)]}
                      </p>
                    </Td>
                    <Td>{team.supplier.name}</Td>
                    <Td align="right">{team.defaultTechnicians}</Td>
                    <Td className="max-w-64 text-xs text-slate-600">
                      {listLabel(team.skills)}
                      <p>{listLabel(team.productTypes, "")}</p>
                    </Td>
                    <Td align="right">{team._count.assignments}</Td>
                    <Td>
                      <Badge tone={team.isActive ? "verde" : "grigio"}>
                        {team.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrapper>
          </CardBody>
        </Card>
      )}
    </>
  );
}
