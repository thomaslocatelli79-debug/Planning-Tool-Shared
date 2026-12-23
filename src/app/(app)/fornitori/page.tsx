import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { can } from "@/lib/domain/permissions";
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
import { SupplierForm } from "@/components/domain/supplier-form";
import { SupplierAdminActions } from "@/components/domain/supplier-admin-actions";

export const metadata = { title: "Suppliers" };

export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<{ nuova?: string }>;
}) {
  const user = await requirePermission("fornitori.gestisci");
  const { nuova } = await searchParams;
  const canManage = can(user.role, "fornitori.gestisci");

  const suppliers = await prisma.supplier.findMany({
    where: { deletedAt: null },
    include: {
      _count: {
        select: {
          teams: { where: { deletedAt: null } },
          users: { where: { deletedAt: null } },
        },
      },
    },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });

  const showForm = nuova === "1" && canManage;

  return (
    <>
      <PageHeader
        title="Suppliers"
        description="Installer and subcontractor records. Create the supplier here before the crews, or import from Excel in Customisation."
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "Planning", href: "/planning" },
              { label: "Suppliers" },
            ]}
          />
        }
        actions={
          <>
            <ButtonLink href="/personalizzazione" variant="secondario">
              Excel import
            </ButtonLink>
            <ButtonLink href="/squadre" variant="secondario">
              Crews
            </ButtonLink>
            {canManage ? (
              showForm ? (
                <ButtonLink href="/fornitori" variant="secondario">
                  Close form
                </ButtonLink>
              ) : (
                <ButtonLink href="/fornitori?nuova=1">New supplier</ButtonLink>
              )
            ) : null}
          </>
        }
      />

      {showForm ? (
        <Card className="mb-4">
          <CardHeader title="New supplier" />
          <CardBody className="py-5">
            <SupplierForm
              mode="creazione"
              values={{
                code: "",
                name: "",
                city: "",
                province: "",
                contactName: "",
                phone: "",
                email: "",
                notes: "",
                defaultTechniciansPerTeam: 2,
                isActive: true,
                createFirstTeam: true,
                teamCode: "",
                teamName: "Squadra 1",
                leadName: "",
              }}
            />
          </CardBody>
        </Card>
      ) : null}

      {suppliers.length === 0 ? (
        <EmptyState
          title="No suppliers on record"
          description="Create the first supplier (with the first crew) or import the Excel file from Customisation."
          action={
            canManage ? (
              <ButtonLink href="/fornitori?nuova=1">New supplier</ButtonLink>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardBody className="px-0 py-0">
            <TableWrapper caption="Supplier list">
              <thead>
                <tr>
                  <Th>Code</Th>
                  <Th>Name</Th>
                  <Th>Base</Th>
                  <Th align="right">Crews</Th>
                  <Th align="right">Users</Th>
                  <Th align="right">Tech./crew</Th>
                  <Th>Status</Th>
                  {canManage ? <Th align="right">Actions</Th> : null}
                </tr>
              </thead>
              <tbody>
                {suppliers.map((supplier) => (
                  <tr key={supplier.id} className="hover:bg-slate-50">
                    <Td>
                      <span className="font-semibold text-brand-700">
                        {supplier.code}
                      </span>
                    </Td>
                    <Td>
                      <p className="font-medium text-slate-900">{supplier.name}</p>
                      {supplier.contactName ? (
                        <p className="text-xs text-slate-500">
                          Contact: {supplier.contactName}
                          {supplier.phone ? ` · ${supplier.phone}` : ""}
                        </p>
                      ) : null}
                    </Td>
                    <Td>
                      {supplier.city
                        ? `${supplier.city}${supplier.province ? ` (${supplier.province})` : ""}`
                        : "—"}
                    </Td>
                    <Td align="right">
                      <Link
                        href="/squadre"
                        className="font-semibold text-brand-700 underline"
                      >
                        {supplier._count.teams}
                      </Link>
                    </Td>
                    <Td align="right">{supplier._count.users}</Td>
                    <Td align="right">{supplier.defaultTechniciansPerTeam}</Td>
                    <Td>
                      <Badge tone={supplier.isActive ? "verde" : "grigio"}>
                        {supplier.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </Td>
                    {canManage ? (
                      <Td align="right">
                        <SupplierAdminActions
                          supplierId={supplier.id}
                          code={supplier.code}
                          isActive={supplier.isActive}
                        />
                      </Td>
                    ) : null}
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
