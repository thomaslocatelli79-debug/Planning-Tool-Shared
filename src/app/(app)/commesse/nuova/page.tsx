import { requirePermission } from "@/lib/auth/guard";
import { loadFormOptions } from "@/lib/services/projects";
import { Breadcrumb, Card, CardBody, PageHeader } from "@/components/ui";
import { ProjectForm } from "@/components/domain/project-form";

export const metadata = { title: "New Project" };

export default async function NewProjectPage() {
  await requirePermission("commesse.crea");
  const options = await loadFormOptions();

  return (
    <>
      <PageHeader
        title="New Project"
        description="Complete the essential sections. You can add technical data and readiness immediately afterwards."
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "Dashboard", href: "/dashboard" },
              { label: "Projects", href: "/commesse" },
              { label: "New" },
            ]}
          />
        }
      />

      <Card>
        <CardBody className="py-5">
          <ProjectForm
            mode="creazione"
            suppliers={options.suppliers}
            planners={options.planners}
            values={{
              code: "",
              title: "",
              customerName: "",
              siteAddress: "",
              zipCode: "",
              city: "",
              province: "",
              region: "",
              macroArea: "NORD",
              latitude: null,
              longitude: null,
              contactName: "",
              contactPhone: "",
              contactEmail: "",
              plannerId: null,
              supplierId:
                options.suppliers.find((supplier) => supplier.isMainInstaller)?.id ?? null,
              priority: "NORMALE",
              customerTargetDate: null,
              earliestDate: null,
              latestDate: null,
              hasContractConstraint: false,
              description: "",
              externalLink: "",
            }}
          />
        </CardBody>
      </Card>
    </>
  );
}
