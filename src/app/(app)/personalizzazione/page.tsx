import { requireReadyUser } from "@/lib/auth/guard";
import { can } from "@/lib/domain/permissions";
import { prisma } from "@/lib/db";
import { DEFAULT_CONFIG_CATALOGS } from "@/lib/domain/config-catalog";
import { PageHeader, Panel } from "@/components/ui";
import {
  PersonalizzazioneClient,
  ProductsToInstallSection,
} from "@/components/domain/personalizzazione-client";
import { CustomerMailTemplatesAdmin } from "@/components/domain/customer-mail-templates-admin";
import { loadMasterTemplates, loadPostSalesEmail } from "@/lib/services/customer-mail";
import { redirect } from "next/navigation";

export const metadata = { title: "Customisation" };

export default async function PersonalizzazionePage() {
  const user = await requireReadyUser();
  if (!can(user.role, "personalizzazione.gestisci")) {
    redirect("/403");
  }

  const options = await prisma.configOption.findMany({
    where: { deletedAt: null },
    orderBy: [{ category: "asc" }, { sortOrder: "asc" }],
  });

  const suppliers = await prisma.supplier.count({ where: { deletedAt: null } });
  const teams = await prisma.team.count({ where: { deletedAt: null } });
  const mailTemplates = await loadMasterTemplates();
  const postSales = await loadPostSalesEmail();

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customisation"
        description="Admin only: operational catalogues and supplier Excel import. No destructive deletion — use Active/Inactive."
      />
      <Panel>
        <p className="text-sm text-slate-700">
          Current suppliers: <strong>{suppliers}</strong> · Crews:{" "}
          <strong>{teams}</strong>
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Go-live sequence: Admin → Customisation → Excel template →
          Import → Update → create supplier users.
        </p>
      </Panel>
      <ProductsToInstallSection
        options={options.map((option) => ({
          id: option.id,
          category: option.category,
          code: option.code,
          label: option.label,
          sortOrder: option.sortOrder,
          isActive: option.isActive,
          requiresText: option.requiresText,
        }))}
      />
      <CustomerMailTemplatesAdmin
        templates={{
          PREPLANNING: {
            subject: mailTemplates.PREPLANNING.subject,
            intro: mailTemplates.PREPLANNING.intro,
            main: mailTemplates.PREPLANNING.main,
            closing: mailTemplates.PREPLANNING.closing,
          },
          INSTALLATION_PLANNED: {
            subject: mailTemplates.INSTALLATION_PLANNED.subject,
            intro: mailTemplates.INSTALLATION_PLANNED.intro,
            main: mailTemplates.INSTALLATION_PLANNED.main,
            closing: mailTemplates.INSTALLATION_PLANNED.closing,
          },
          CUSTOMER_PROBLEM: {
            subject: mailTemplates.CUSTOMER_PROBLEM.subject,
            intro: mailTemplates.CUSTOMER_PROBLEM.intro,
            main: mailTemplates.CUSTOMER_PROBLEM.main,
            closing: mailTemplates.CUSTOMER_PROBLEM.closing,
          },
          COMPLETION: {
            subject: mailTemplates.COMPLETION.subject,
            intro: mailTemplates.COMPLETION.intro,
            main: mailTemplates.COMPLETION.main,
            closing: mailTemplates.COMPLETION.closing,
          },
        }}
        postSalesEmail={postSales.stored}
      />
      <PersonalizzazioneClient
        catalogs={DEFAULT_CONFIG_CATALOGS.map((c) => ({
          category: c.category,
          label: c.label,
        }))}
        options={options.map((o) => ({
          id: o.id,
          category: o.category,
          code: o.code,
          label: o.label,
          sortOrder: o.sortOrder,
          isActive: o.isActive,
          requiresText: o.requiresText,
        }))}
      />
    </div>
  );
}
