import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { canSeeProject } from "@/lib/domain/permissions";
import { loadFormOptions } from "@/lib/services/projects";
import { Breadcrumb, ButtonLink, Card, CardBody, PageHeader } from "@/components/ui";
import { ProjectForm } from "@/components/domain/project-form";

export const metadata = { title: "Edit project" };

export default async function EditProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("commesse.modifica");
  const { id } = await params;

  const project = await prisma.project.findFirst({
    where: { id, deletedAt: null },
  });
  if (!project) notFound();
  if (
    !canSeeProject(
      { id: user.id, role: user.role, supplierId: user.supplierId },
      { supplierId: project.supplierId },
    )
  ) {
    notFound();
  }

  const options = await loadFormOptions();

  return (
    <>
      <PageHeader
        title={`Edit ${project.code}`}
        description={project.customerName}
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "Dashboard", href: "/dashboard" },
              { label: "Projects", href: "/commesse" },
              { label: project.code, href: `/commesse/${project.id}` },
              { label: "Edit" },
            ]}
          />
        }
        actions={
          <ButtonLink href={`/commesse/${project.id}`} variant="secondario">
            Back to the project
          </ButtonLink>
        }
      />

      <Card>
        <CardBody className="py-5">
          <ProjectForm
            mode="modifica"
            suppliers={options.suppliers}
            planners={options.planners}
            values={{
              id: project.id,
              version: project.version,
              code: project.code,
              title: project.title,
              customerName: project.customerName,
              siteAddress: project.siteAddress,
              zipCode: project.zipCode,
              city: project.city,
              province: project.province,
              region: project.region,
              macroArea: project.macroArea,
              latitude: project.latitude,
              longitude: project.longitude,
              contactName: project.contactName,
              contactPhone: project.contactPhone,
              contactEmail: project.contactEmail,
              plannerId: project.plannerId,
              supplierId: project.supplierId,
              priority: project.priority,
              customerTargetDate: project.customerTargetDate,
              earliestDate: project.earliestDate,
              latestDate: project.latestDate,
              hasContractConstraint: project.hasContractConstraint,
              description: project.description,
              externalLink: project.externalLink,
            }}
          />
        </CardBody>
      </Card>
    </>
  );
}
