import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { canSeeProject } from "@/lib/domain/permissions";
import {
  CIVIL_OPTIONS,
  DELIVERY_OPTIONS,
  ELECTRICAL_OPTIONS,
  HS_DOCS_OPTIONS,
  LIFT_RESP_OPTIONS,
  LIFT_TYPE_OPTIONS,
  SITE_ACCESS_OPTIONS,
  UNLOADING_OPTIONS,
  labelForSchedaCode,
  schedaInputFromProject,
} from "@/lib/domain/scheda-operativa";
import { CUSTOMER_COMMUNICATION_LABELS } from "@/lib/domain/customer-communication";
import {
  asIssueCategory,
  asIssueSeverity,
  asPlanningStatus,
  asProjectStatus,
} from "@/lib/domain/coerce";
import {
  ISSUE_CATEGORY_LABELS,
  ISSUE_SEVERITY_LABELS,
  PLANNING_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
} from "@/lib/domain/labels";
import { formatDay, formatRange } from "@/lib/utils/dates";
import {
  AutoPrintOnLoad,
  StampaPageToolbar,
} from "@/components/domain/scheda-print-actions";
import { PRODUCT_NAME } from "@/lib/domain/product-branding";
import type { ReactNode } from "react";

function labelsForCodes(
  options: readonly { code: string; label: string }[],
  codes: string[],
): string {
  if (!codes.length) return "—";
  return codes
    .map((c) => labelForSchedaCode(options, c) || c)
    .filter(Boolean)
    .join(", ");
}

export default async function SchedaStampaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ auto?: string }>;
}) {
  const user = await requirePermission("commesse.visualizza");
  const { id } = await params;
  const { auto } = await searchParams;

  const project = await prisma.project.findFirst({
    where: { id, deletedAt: null },
    include: {
      supplier: { select: { name: true } },
      assignedTeam: { select: { code: true, name: true } },
      assignments: {
        where: { deletedAt: null, status: "ATTIVA" },
        take: 1,
        include: { team: { select: { code: true, name: true } } },
      },
      issues: {
        where: {
          deletedAt: null,
          status: { in: ["APERTO", "IN_GESTIONE"] },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          category: true,
          severity: true,
          description: true,
        },
      },
    },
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

  const assignment = project.assignments[0] ?? null;
  const teamLabel = assignment?.team
    ? `${assignment.team.code} - ${assignment.team.name}`
    : project.assignedTeam
      ? `${project.assignedTeam.code} - ${project.assignedTeam.name}`
      : "To be assigned";

  const scheda = schedaInputFromProject({
    hsSiteAccessStatus: project.hsSiteAccessStatus,
    hsDocsStatus: project.hsDocsStatus,
    electricalPreparationsJson: project.electricalPreparationsJson,
    electricalOtherText: project.electricalOtherText,
    civilPreparationsJson: project.civilPreparationsJson,
    civilOtherText: project.civilOtherText,
    otherWorksNote: project.otherWorksNote,
    deliveryStatus: project.deliveryStatus,
    unloadingStatus: project.unloadingStatus,
    liftingResponsibility: project.liftingResponsibility,
    liftingEquipmentTypesJson: project.liftingEquipmentTypesJson,
    liftingOtherText: project.liftingOtherText,
  });

  const customerLabel =
    CUSTOMER_COMMUNICATION_LABELS[
      project.customerCommunicationStatus as keyof typeof CUSTOMER_COMMUNICATION_LABELS
    ] ?? project.customerCommunicationStatus;

  return (
    <div className="scheda-stampa mx-auto max-w-3xl bg-white p-4 text-slate-900 sm:p-6">
      {auto === "1" ? <AutoPrintOnLoad /> : null}
      <StampaPageToolbar projectId={project.id} />

      <header className="mb-6 border-b border-slate-300 pb-4">
        <img
          src="/brand/logo-horizontal.svg"
          alt={PRODUCT_NAME}
          className="mb-3 h-10 w-auto print:h-8"
        />
        <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
          {PRODUCT_NAME}
        </p>
        <h1 className="text-2xl font-bold">Operational Sheet</h1>
        <p className="mt-1 text-sm text-slate-700">
          {project.code} — {project.customerName}
        </p>
        <p className="text-sm text-slate-600">
          {project.siteAddress} · {project.city} ({project.province})
        </p>
      </header>

      <Section title="Planning">
        <Row label="Period" value={formatRange(assignment?.startDate ?? project.plannedStart, assignment?.endDate ?? project.plannedEnd)} />
        <Row label="Duration" value={`${assignment?.durationDays ?? project.durationDays ?? "—"} days`} />
        <Row label="Technicians" value={String(assignment?.technicians ?? project.technicians ?? "—")} />
        <Row label="Crew" value={teamLabel} />
        <Row label="Supplier" value={project.supplier?.name ?? "—"} />
      </Section>

      <Section title="Customer">
        <Row label="Customer" value={project.customerName} />
        <Row label="Communication" value={customerLabel} />
      </Section>

      <Section title="Accesso / H&S">
        <Row
          label="Access"
          value={labelForSchedaCode(SITE_ACCESS_OPTIONS, scheda.siteAccess) || "—"}
        />
        <Row
          label="Documentation"
          value={labelForSchedaCode(HS_DOCS_OPTIONS, scheda.hsDocs) || "—"}
        />
      </Section>

      <Section title="Electrical preparations">
        <p>{labelsForCodes(ELECTRICAL_OPTIONS, scheda.electrical)}</p>
        {scheda.electricalOther ? (
          <p className="mt-1 text-sm">Other: {scheda.electricalOther}</p>
        ) : null}
      </Section>

      <Section title="Civil preparations">
        <p>{labelsForCodes(CIVIL_OPTIONS, scheda.civil)}</p>
        {scheda.civilOther ? (
          <p className="mt-1 text-sm">Other: {scheda.civilOther}</p>
        ) : null}
      </Section>

      <Section title="Other works">
        <p>{scheda.otherWorksNa ? "None / N/A" : scheda.otherWorks || "—"}</p>
      </Section>

      <Section title="Lifting equipment">
        <Row
          label="Responsibility"
          value={
            labelForSchedaCode(LIFT_RESP_OPTIONS, scheda.liftResponsibility) ||
            "—"
          }
        />
        <Row
          label="Types"
          value={labelsForCodes(LIFT_TYPE_OPTIONS, scheda.liftTypes)}
        />
        {scheda.liftOther ? (
          <p className="mt-1 text-sm">Other: {scheda.liftOther}</p>
        ) : null}
      </Section>

      <Section title="Logistica">
        <Row
          label="Delivery"
          value={labelForSchedaCode(DELIVERY_OPTIONS, scheda.delivery) || "—"}
        />
        <Row
          label="Unloading"
          value={labelForSchedaCode(UNLOADING_OPTIONS, scheda.unloading) || "—"}
        />
      </Section>

      <Section title="Installer notes">
        <p>{project.installerNote?.trim() || "—"}</p>
      </Section>

      <Section title="Open issues">
        {project.issues.length === 0 ? (
          <p>No open issues</p>
        ) : (
          <ul className="list-disc pl-5">
            {project.issues.map((issue, idx) => (
              <li key={idx}>
                [{ISSUE_SEVERITY_LABELS[asIssueSeverity(issue.severity)]}]{" "}
                {ISSUE_CATEGORY_LABELS[asIssueCategory(issue.category)]}: {issue.description}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Planning status">
        <Row label="Status" value={PROJECT_STATUS_LABELS[asProjectStatus(project.status)]} />
        <Row label="Planning" value={PLANNING_STATUS_LABELS[asPlanningStatus(project.planningStatus)]} />
        <Row
          label="Forced planning"
          value={project.greenLightForced ? "Yes" : "No"}
        />
      </Section>

      <footer className="mt-8 border-t border-slate-200 pt-3 text-xs text-slate-500">
        Generated on {formatDay(new Date())} by {user.fullName}
      </footer>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="scheda-stampa-section mb-5 break-inside-avoid">
      <h2 className="mb-2 border-b border-slate-200 pb-1 text-sm font-bold uppercase tracking-wide text-slate-800">
        {title}
      </h2>
      <div className="space-y-1 text-sm">{children}</div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[10rem_1fr] gap-2">
      <dt className="font-semibold text-slate-600">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
