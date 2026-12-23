import { notFound } from "next/navigation";
import Link from "next/link";
import { MapPin, Trash2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { can, canRegisterCustomerContact } from "@/lib/domain/permissions";
import { canAccessProjectOrAssignedReturn } from "@/lib/security/scope";
import { settings } from "@/lib/services/settings";
import {
  evaluateProjectDetail,
  loadProjectDetail,
} from "@/lib/services/project-context";
import {
  Badge,
  Breadcrumb,
  ButtonLink,
  Card,
  CardBody,
  PageHeader,
  ProgressBar,
} from "@/components/ui";
import { QuickActionForm } from "@/components/ui/action-form";
import { readinessTone } from "@/components/ui/tone";
import { SummaryPanel } from "@/components/domain/summary-panel";
import { TechnicalPanel } from "@/components/domain/technical-panel";
import { SchedaOperativaPanel } from "@/components/domain/scheda-operativa-panel";
import { ChatPanel } from "@/components/domain/chat-panel";
import { IssuesPanel } from "@/components/domain/issues-panel";
import { CheckCommessaButton } from "@/components/domain/check-commessa-button";
import {
  loadRuntimeMenus,
  mergeCatalogChoices,
} from "@/lib/services/config-options";
import { buildProductChoices } from "@/lib/services/planned-products";
import { syncProjectCompletion } from "@/lib/services/project-completion";
import {
  GreenLightBadge,
  PriorityBadge,
  ProjectStatusBadge,
} from "@/components/domain/status-badges";
import { deleteProjectAction } from "@/app/actions/projects";
import { formatDay, formatRange } from "@/lib/utils/dates";
import { ProjectPlanningActions } from "@/components/domain/project-planning-actions";
import { ActivityPanel } from "@/components/domain/planning-actions";
import { InstallationQuantityPanel } from "@/components/domain/installation-quantity-panel";
import { InstalledProductsOverview } from "@/components/domain/installed-products-overview";
import { RecordOmittedQuantities } from "@/components/domain/record-omitted-quantities";
import { buildInstallationOverview } from "@/lib/domain/installation-overview";
import {
  listInstallationQuantities,
  loadInstallationFormContext,
} from "@/lib/services/installation-quantity";
import { asStringArray } from "@/lib/utils/json-array";
import { ExternalHttpsLink } from "@/components/domain/external-https-link";
import {
  buildPlanningFocusHref,
  resolvePlanningFocus,
} from "@/lib/domain/planning-focus";

const SECTIONS = [
  { key: "sintesi", label: "Summary" },
  { key: "tecnici", label: "Technical data" },
  { key: "operativa", label: "Operational Sheet" },
  { key: "chat", label: "Project chat" },
  { key: "problemi", label: "Issues" },
] as const;

type SectionKey = (typeof SECTIONS)[number]["key"];

function resolveSection(value: string | undefined): SectionKey {
  // Alias legacy URL
  if (value === "readiness") return "operativa";
  if (value === "pianificazione" || value === "cronologia") return "chat";
  if (value === "mezzi") return "operativa";
  const found = SECTIONS.find((section) => section.key === value);
  return found?.key ?? "sintesi";
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sezione?: string }>;
}) {
  const user = await requirePermission("commesse.visualizza");
  const { id } = await params;
  const { sezione } = await searchParams;
  const section = resolveSection(sezione);

  const exists = await prisma.project.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, supplierId: true },
  });
  if (!exists) notFound();
  if (
    !(await canAccessProjectOrAssignedReturn(
      { id: user.id, role: user.role, supplierId: user.supplierId },
      { id: exists.id, supplierId: exists.supplierId },
    ))
  ) {
    notFound();
  }

  const { isInstallerRole } = await import("@/lib/domain/enums");
  const isInstaller = isInstallerRole(user.role);
  const project = await loadProjectDetail(id, {
    hideInternalComments: isInstaller,
  });
  await syncProjectCompletion(project.id);
  const evaluation = evaluateProjectDetail(project);
  const forcePlanningEnabled = await settings.forcePlanningEnabled();
  const runtimeMenus = await loadRuntimeMenus();
  const productOptions =
    section === "tecnici"
      ? await prisma.configOption.findMany({
          where: { category: "PRODUCT_TYPE", deletedAt: null },
          orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
          select: { code: true, label: true, isActive: true, sortOrder: true },
        })
      : [];
  const plannedProducts = buildProductChoices(
    productOptions,
    (project.technicalData?.productLines ?? [])
      .filter((line) => line.deletedAt == null)
      .map((line) => ({ code: line.category, quantity: line.quantity })),
  );
  const installationForm = await loadInstallationFormContext(project.id);
  const installationRows = await listInstallationQuantities(project.id);
  const installationOverview = buildInstallationOverview({
    planned: installationForm.products.map((product) => ({
      code: product.code,
      label: product.label,
      quantity: product.plannedQuantity,
    })),
    records: installationRows.map((row) => ({
      productCode: row.productCode,
      productLabel: row.productLabel,
      quantity: row.quantity,
      supplierName: row.supplier.name,
      deletedAt: row.deletedAt,
    })),
    completed: project.status === "COMPLETATA" || project.status === "ARCHIVIATA",
  });
  const activeAssignment = project.assignments.find(
    (assignment) => assignment.status === "ATTIVA",
  );
  const canUpdateProgress = can(user.role, "avanzamento.aggiorna") && !isInstaller;
  const canCorrectQuantities =
    !isInstaller &&
    (can(user.role, "avanzamento.aggiorna") || can(user.role, "ritorni.gestisci"));
  const recordedProductCodes = installationRows
    .filter((row) => row.deletedAt == null)
    .map((row) => row.productCode);
  const omittedProducts = installationForm.products.filter(
    (product) => !recordedProductCodes.includes(product.code),
  );
  const canRecordOmitted =
    canUpdateProgress &&
    Boolean(project.finalOutcome) &&
    omittedProducts.length > 0;

  const issuesForPanel = project.issues.map((issue) => ({
    id: issue.id,
    category: issue.category,
    severity: issue.severity,
    status: issue.status,
    description: issue.description,
    occurredAt: issue.occurredAt,
    responsibility: issue.responsibility,
    ownerName: issue.ownerName,
    requiredAction: issue.requiredAction,
    dueDate: issue.dueDate,
    impactsPlanning: issue.impactsPlanning,
    proposedNewDate: issue.proposedNewDate,
    resolutionNote: issue.resolutionNote,
    teamLabel: issue.team ? `${issue.team.code} - ${issue.team.name}` : null,
    authorLabel: null,
  }));

  const issueTeams =
    section === "problemi"
      ? await prisma.team.findMany({
          where: {
            deletedAt: null,
            ...(isInstaller && user.supplierId ? { supplierId: user.supplierId } : {}),
          },
          select: { id: true, code: true, name: true },
          orderBy: { code: "asc" },
        })
      : [];

  const planningHref = buildPlanningFocusHref(
    resolvePlanningFocus(
      project.id,
      project.assignments.map((row) => ({
        id: row.id,
        status: row.status,
        startDate: row.startDate,
        endDate: row.endDate,
        teamId: row.teamId,
        teamCode: row.team.code,
      })),
    ),
  );

  const blockingReasons = evaluation.evaluation.missing.map((item) => item.label);

  return (
    <>
      <PageHeader
        title={`${project.code} - ${project.customerName}`}
        description={project.title}
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "Planning", href: "/planning" },
              { label: "Projects", href: "/commesse" },
              { label: project.code },
            ]}
          />
        }
        actions={
          <div className="flex max-w-full flex-wrap items-center justify-end gap-2 lg:flex-nowrap">
            <CheckCommessaButton
              outcome={evaluation.outcome}
              blockingReasons={blockingReasons}
              projectId={project.id}
              role={user.role}
              greenLight={project.greenLight}
              greenLightForced={project.greenLightForced}
              greenLightReason={project.greenLightReason}
              forcePlanningEnabled={forcePlanningEnabled}
            />
            <ProjectPlanningActions projectId={project.id} />
            <ButtonLink
              href={planningHref}
              variant="secondario"
              data-testid="planning-from-commission"
            >
              Planning
            </ButtonLink>
            {can(user.role, "commesse.modifica") ? (
              <ButtonLink href={`/commesse/${project.id}/modifica`}>Edit</ButtonLink>
            ) : null}
            {can(user.role, "commesse.archivia") ? (
              <QuickActionForm
                action={deleteProjectAction}
                hidden={{ projectId: project.id }}
                variant="pericolo"
                size="normale"
                confirmMessage="Delete this project?"
                title="Delete project"
              >
                <Trash2 className="size-4" aria-hidden />
                <span className="sr-only sm:not-sr-only sm:inline">Delete</span>
              </QuickActionForm>
            ) : null}
          </div>
        }
      />

      <Card className="mb-4">
        <CardBody className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <ProjectStatusBadge status={project.status} />
            <GreenLightBadge
              greenLight={project.greenLight}
              forced={project.greenLightForced}
            />
            <PriorityBadge priority={project.priority} />
            {evaluation.openIssues > 0 ? (
              <Badge tone="rosso">
                {evaluation.openIssues}{" "}
                {evaluation.openIssues === 1 ? "open issue" : "open issues"}
              </Badge>
            ) : (
              <Badge tone="verde">No open issues</Badge>
            )}
          </div>

          <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="font-semibold text-slate-600">Location</p>
              <p className="text-slate-900">
                {project.city} ({project.province})
              </p>
              {project.mapsUrl ? (
                <ExternalHttpsLink
                  href={project.mapsUrl}
                  className="inline-flex items-center gap-1 text-brand-700 underline"
                  testId="commission-maps-link"
                >
                  <MapPin className="size-4" aria-hidden="true" />
                  Map
                </ExternalHttpsLink>
              ) : null}
            </div>
            <div>
              <p className="font-semibold text-slate-600">Planned period</p>
              <p className="text-slate-900">
                {formatRange(project.plannedStart, project.plannedEnd)}
              </p>
              <p className="text-slate-600">
                {project.durationDays ? `${project.durationDays} days` : "duration to be set"}
                {project.technicians ? ` - ${project.technicians} technicians` : ""}
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-600">Crew</p>
              <p className="text-slate-900">
                {project.assignedTeam
                  ? `${project.assignedTeam.code} - ${project.assignedTeam.name}`
                  : "To assign"}
              </p>
              <p className="text-slate-600">
                {project.supplier?.name ?? "Supplier to assign"}
              </p>
            </div>
            <div>
              <ProgressBar
                label={
                  evaluation.readiness.percent >= 100
                    ? "Operational Sheet (complete)"
                    : "Operational Sheet (data entered)"
                }
                value={evaluation.readiness.percent}
                tone={readinessTone(
                  evaluation.readiness.percent,
                  evaluation.readiness.blockingOpenCount,
                )}
              />
              <p className="mt-1 text-slate-600">
                Customer date: {formatDay(project.customerTargetDate)}
              </p>
            </div>
          </div>
        </CardBody>
      </Card>

      <nav aria-label="Project sections" className="mb-4 overflow-x-auto">
        <ul className="flex min-w-max gap-1 border-b border-slate-200">
          {SECTIONS.map((item) => {
            const isActive = item.key === section;
            return (
              <li key={item.key}>
                <Link
                  href={`/commesse/${project.id}?sezione=${item.key}`}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-block min-h-11 rounded-t-lg px-4 py-2.5 text-base font-semibold ${
                    isActive
                      ? "border-x border-t border-slate-200 bg-white text-brand-800"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {section === "sintesi" ? (
        <div className="space-y-4">
          <InstalledProductsOverview
            overview={installationOverview}
            canManage={canCorrectQuantities}
            canRecord={canRecordOmitted}
          />
          <InstallationQuantityPanel
            canCorrect={canCorrectQuantities}
            rows={installationRows.map((row) => ({
              id: row.id,
              productLabel: row.productLabel,
              productCode: row.productCode,
              quantity: row.quantity,
              occurredAt: row.occurredAt,
              source: row.source,
              supplierName: row.supplier.name,
              recordedByName: row.recordedBy?.fullName ?? null,
              deletedAt: row.deletedAt,
              note: row.note,
            }))}
          />
          {canRecordOmitted ? (
            <RecordOmittedQuantities
              projectId={project.id}
              products={installationForm.products}
              extraProducts={installationForm.extraProducts}
              contractors={installationForm.contractors}
              recordedProductCodes={recordedProductCodes}
              notPerformed={project.finalOutcome === "NON_ESEGUITA"}
            />
          ) : null}
          <SummaryPanel
            project={project}
            role={user.role}
            canRegisterContact={canRegisterCustomerContact(user.role)}
            canChangeStatus={can(user.role, "commesse.modifica")}
            canDuplicate={can(user.role, "commesse.duplica")}
          />
          {canUpdateProgress && activeAssignment && project.status !== "COMPLETATA" ? (
            <ActivityPanel
              projectId={project.id}
              canUpdate={canUpdateProgress}
              canComplete={canUpdateProgress}
              defaults={{
                technicians: activeAssignment.technicians,
                durationDays: activeAssignment.durationDays,
                endDate: activeAssignment.endDate,
              }}
              installedProducts={installationForm.products}
              extraProducts={installationForm.extraProducts}
              contractors={installationForm.contractors}
              recordedProductCodes={recordedProductCodes}
            />
          ) : null}
        </div>
      ) : null}

      {section === "tecnici" ? (
        <TechnicalPanel
          projectId={project.id}
          canEdit={can(user.role, "tecnici.modifica")}
          version={project.version}
          products={plannedProducts}
          values={{
            installationType: project.technicalData?.installationType ?? null,
            workArea: project.technicalData?.workArea ?? null,
            siteType: project.technicalData?.siteType ?? null,
            technicalDefinitionType:
              project.technicalData?.technicalDefinitionType ?? null,
            activitiesRequested:
              asStringArray(project.technicalData?.activitiesRequestedJson),
            activitiesOtherText: project.technicalData?.activitiesOtherText ?? null,
            technicalNotes: project.technicalData?.technicalNotes ?? null,
          }}
        />
      ) : null}

      {section === "operativa" ? (
        <SchedaOperativaPanel
          projectId={project.id}
          canEdit={can(user.role, "readiness.aggiorna") && !isInstaller}
          catalogs={{
            electrical: mergeCatalogChoices(
              runtimeMenus.ELECTRICAL_WORK,
              asStringArray(project.electricalPreparationsJson),
            ),
            civil: mergeCatalogChoices(
              runtimeMenus.CIVIL_WORK,
              asStringArray(project.civilPreparationsJson),
            ),
            liftTypes: mergeCatalogChoices(
              runtimeMenus.LIFT_EQUIPMENT,
              asStringArray(project.liftingEquipmentTypesJson),
            ),
            liftResp: mergeCatalogChoices(
              runtimeMenus.LIFT_RESPONSIBILITY,
              project.liftingResponsibility,
            ),
            delivery: mergeCatalogChoices(
              runtimeMenus.DELIVERY_STATUS,
              project.deliveryStatus,
            ),
            unloading: mergeCatalogChoices(
              runtimeMenus.UNLOADING_STATUS,
              project.unloadingStatus,
            ),
          }}
          initial={{
            siteAccess: project.hsSiteAccessStatus ?? "",
            hsDocs: project.hsDocsStatus ?? "",
            electrical: asStringArray(project.electricalPreparationsJson),
            electricalOther: project.electricalOtherText ?? null,
            civil: asStringArray(project.civilPreparationsJson),
            civilOther: project.civilOtherText ?? null,
            otherWorks: project.otherWorksNote ?? null,
            delivery: project.deliveryStatus ?? "",
            unloading: project.unloadingStatus ?? "",
            liftResponsibility: project.liftingResponsibility ?? "",
            liftTypes: asStringArray(project.liftingEquipmentTypesJson),
            liftOther: project.liftingOtherText ?? null,
            liftOnSiteStatus: project.liftingEquipmentOnSiteStatus ?? "DA_VERIFICARE",
          }}
        />
      ) : null}

      {section === "chat" ? (
        <ChatPanel
          project={project}
          canComment={can(user.role, "commenti.scrivi")}
        />
      ) : null}

      {section === "problemi" ? (
        <IssuesPanel
          projectId={project.id}
          issues={issuesForPanel}
          teams={issueTeams}
          canCreate={can(user.role, "problemi.crea")}
          canManage={can(user.role, "problemi.gestisci")}
        />
      ) : null}
    </>
  );
}
