/**
 * Caricamento compatto Scheda di lavoro v3 (lazy rispetto al dettaglio completo).
 */
import { prisma } from "@/lib/db";
import { isInstallerRole } from "@/lib/domain/enums";
import {
  parseJsonStringArray,
  type SimplifiedReadinessResult,
} from "@/lib/domain/simplified-readiness";
import type { ScopedUser } from "@/lib/domain/permissions";
import { assertProjectVisibleToUser } from "@/lib/security/scope";
import { AppError } from "@/lib/errors";
import {
  loadRuntimeMenus,
  type RuntimeMenus,
} from "@/lib/services/config-options";
import { installerCanSeeAttachment } from "@/lib/domain/attachments";
import { syncProjectCompletion } from "@/lib/services/project-completion";
import { settings } from "@/lib/services/settings";
import {
  loadInstallationFormContext,
  type InstallationFormContext,
} from "@/lib/services/installation-quantity";

export type WorkCardData = {
  projectId: string;
  code: string;
  title: string;
  customerName: string;
  siteAddress: string;
  city: string;
  province: string;
  supplierId: string | null;
  supplierName: string | null;
  teamId: string | null;
  teamCode: string | null;
  teamName: string | null;
  plannedStart: Date | null;
  plannedEnd: Date | null;
  durationDays: number | null;
  technicians: number | null;
  isPreplanning: boolean;
  planningStatus: string;
  status: string;
  greenLight: boolean;
  installerNotConfirmedFlag: boolean;
  confirmedByCompany: boolean;
  confirmedBySupplier: boolean;
  customerCommunicationStatus: string;
  customerCommunicationDate: Date | null;
  customerCommunicationNote: string | null;
  customerCommunicationNextAt: Date | null;
  contactEmail: string | null;
  simplifiedAccessHsStatus: string;
  electricalPreparations: string[];
  civilPreparations: string[];
  otherWorksNote: string | null;
  liftingResponsibility: string;
  liftingEquipmentTypes: string[];
  unloadingResponsibility: string;
  materialStatus: string;
  simplifiedReadinessResult: SimplifiedReadinessResult;
  readinessPercent: number;
  openIssues: number;
  hasCustomerCausedOpenIssue: boolean;
  hsSiteAccessStatus: string;
  hsDocsStatus: string;
  hsConfirmedAt: Date | null;
  hsNote: string | null;
  deliveryStatus: string;
  unloadingStatus: string;
  installerNote: string | null;
  electricalOtherText: string | null;
  civilOtherText: string | null;
  liftingOtherText: string | null;
  liftingEquipmentOnSiteStatus: string;
  pendingProposal: {
    id: string;
    kind: string;
    startDate: Date;
    endDate: Date;
    teamId: string | null;
    teamCode: string | null;
    technicians: number | null;
    durationDays: number | null;
    motivation: string | null;
    note: string | null;
    createdAt: Date;
  } | null;
  recentComments: Array<{
    id: string;
    body: string;
    authorName: string;
    createdAt: Date;
  }>;
  official: {
    startDate: Date | null;
    endDate: Date | null;
    teamId: string | null;
    teamCode: string | null;
    technicians: number | null;
    durationDays: number | null;
  };
  teams: {
    id: string;
    code: string;
    name: string;
    supplierId: string;
    supplierName: string | null;
    defaultTechnicians: number;
  }[];
  suppliers: { id: string; name: string; defaultTechniciansPerTeam: number }[];
  /** Menu Personalizzazione attivi (Readiness / logistica / H&S). */
  menus: RuntimeMenus;
  activeAllocations: Array<{
    id: string;
    teamId: string;
    teamCode: string;
    teamName: string;
    supplierId: string;
    startDate: Date;
    endDate: Date;
    durationDays: number;
    technicians: number;
    allocationKind: string;
    authorizedOverlap: boolean;
  }>;
  projectVersion: number;
  installationForm: InstallationFormContext;
  attachments: Array<{
    id: string;
    category: string;
    displayName: string;
    externalUrl: string;
    visibility: string;
    createdAt: Date;
    createdByName: string | null;
  }>;
  attachmentConfig: {
    enabled: boolean;
    provider: string;
    canAddReference: boolean;
    deferredSharePoint: boolean;
  };
};

export async function loadWorkCard(
  user: ScopedUser,
  projectId: string,
): Promise<WorkCardData> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null },
    include: {
      supplier: {
        select: {
          id: true,
          name: true,
          defaultTechniciansPerTeam: true,
        },
      },
      assignedTeam: {
        select: { id: true, code: true, name: true, supplier: { select: { name: true } } },
      },
      assignments: {
        where: { deletedAt: null, status: "ATTIVA" },
        include: {
          team: {
            select: {
              id: true,
              code: true,
              name: true,
              supplierId: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      proposals: {
        where: {
          deletedAt: null,
          status: "IN_ATTESA",
          kind: "CONTROPROPOSTA",
        },
        orderBy: { createdAt: "desc" },
        take: 1,
        include: {
          team: { select: { id: true, code: true } },
        },
      },
      comments: {
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 8,
        include: { createdBy: { select: { fullName: true } } },
      },
      attachments: {
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: { createdBy: { select: { fullName: true } } },
      },
      _count: {
        select: {
          issues: {
            where: {
              deletedAt: null,
              status: { in: ["APERTO", "IN_GESTIONE"] },
            },
          },
        },
      },
    },
  });

  if (!project) throw new AppError("Project not found.");
  await assertProjectVisibleToUser(user, project);
  await syncProjectCompletion(project.id);

  const assignment = project.assignments[0] ?? null;
  const proposal = project.proposals[0] ?? null;
  const installer = isInstallerRole(user.role);
  const visibleAssignments = installer && user.supplierId
    ? project.assignments.filter((row) => row.team.supplierId === user.supplierId)
    : project.assignments;
  const primaryVisible = visibleAssignments[0] ?? assignment;

  const teamWhere = isInstallerRole(user.role) && user.supplierId
    ? { supplierId: user.supplierId, deletedAt: null, isActive: true }
    : { deletedAt: null, isActive: true };

  const [teams, suppliers, menus, attachmentsEnabled, attachmentsProvider, customerCausedIssueCount, installationForm] =
    await Promise.all([
    prisma.team.findMany({
      where: teamWhere,
      select: {
        id: true,
        code: true,
        name: true,
        supplierId: true,
        defaultTechnicians: true,
        supplier: { select: { name: true } },
      },
      orderBy: { code: "asc" },
      take: 80,
    }),
    isInstallerRole(user.role)
      ? Promise.resolve(
          project.supplier
            ? [
                {
                  id: project.supplier.id,
                  name: project.supplier.name,
                  defaultTechniciansPerTeam:
                    project.supplier.defaultTechniciansPerTeam,
                },
              ]
            : [],
        )
      : prisma.supplier.findMany({
          where: { deletedAt: null, isActive: true },
          select: {
            id: true,
            name: true,
            defaultTechniciansPerTeam: true,
          },
          orderBy: { name: "asc" },
        }),
    loadRuntimeMenus(),
    settings.attachmentsEnabled(),
    settings.attachmentsProvider(),
    installer
      ? Promise.resolve(0)
      : prisma.issue.count({
          where: {
            projectId: project.id,
            deletedAt: null,
            status: { in: ["APERTO", "IN_GESTIONE"] },
            responsibility: "CLIENTE",
          },
        }),
    loadInstallationFormContext(project.id),
  ]);
  const attachmentProvider = attachmentsProvider.toUpperCase();
  const deferredSharePoint = attachmentProvider === "SHAREPOINT_DEFERRED";
  const canAddReference =
    attachmentsEnabled &&
    (attachmentProvider === "EXTERNAL_LINK" || deferredSharePoint);

  return {
    projectId: project.id,
    projectVersion: project.version,
    installationForm,
    code: project.code,
    title: project.title,
    customerName: project.customerName,
    siteAddress: project.siteAddress,
    city: project.city,
    province: project.province,
    supplierId: project.supplierId,
    supplierName: project.supplier?.name ?? null,
    teamId: primaryVisible?.teamId ?? project.assignedTeamId,
    teamCode: primaryVisible?.team.code ?? project.assignedTeam?.code ?? null,
    teamName: primaryVisible?.team.name ?? project.assignedTeam?.name ?? null,
    plannedStart: primaryVisible?.startDate ?? project.plannedStart,
    plannedEnd: primaryVisible?.endDate ?? project.plannedEnd,
    durationDays: primaryVisible?.durationDays ?? project.durationDays,
    technicians: primaryVisible?.technicians ?? project.technicians,
    isPreplanning: project.isPreplanning,
    planningStatus: project.planningStatus,
    status: project.status,
    greenLight: project.greenLight,
    installerNotConfirmedFlag: project.installerNotConfirmedFlag,
    confirmedByCompany: assignment?.confirmedByCompany ?? false,
    confirmedBySupplier: assignment?.confirmedBySupplier ?? false,
    customerCommunicationStatus: project.customerCommunicationStatus,
    customerCommunicationDate: project.customerCommunicationDate,
    customerCommunicationNote: project.customerCommunicationNote,
    customerCommunicationNextAt: project.customerCommunicationNextAt,
    contactEmail: installer ? null : (project.contactEmail ?? null),
    simplifiedAccessHsStatus: project.simplifiedAccessHsStatus,
    electricalPreparations: parseJsonStringArray(
      project.electricalPreparationsJson,
    ),
    civilPreparations: parseJsonStringArray(project.civilPreparationsJson),
    otherWorksNote: project.otherWorksNote,
    liftingResponsibility: project.liftingResponsibility,
    liftingEquipmentTypes: parseJsonStringArray(
      project.liftingEquipmentTypesJson,
    ),
    unloadingResponsibility: project.unloadingResponsibility,
    materialStatus: project.materialStatus,
    simplifiedReadinessResult:
      project.simplifiedReadinessResult as SimplifiedReadinessResult,
    readinessPercent: project.readinessPercent,
    openIssues: project._count.issues,
    hasCustomerCausedOpenIssue: !installer && customerCausedIssueCount > 0,
    hsSiteAccessStatus: project.hsSiteAccessStatus,
    hsDocsStatus: project.hsDocsStatus,
    hsConfirmedAt: project.hsConfirmedAt,
    hsNote: project.hsNote,
    deliveryStatus: project.deliveryStatus,
    unloadingStatus: project.unloadingStatus,
    installerNote: project.installerNote,
    electricalOtherText: project.electricalOtherText,
    civilOtherText: project.civilOtherText,
    liftingOtherText: project.liftingOtherText,
    liftingEquipmentOnSiteStatus:
      project.liftingEquipmentOnSiteStatus ?? "DA_VERIFICARE",
    pendingProposal: proposal
      ? {
          id: proposal.id,
          kind: proposal.kind,
          startDate: proposal.startDate,
          endDate: proposal.endDate,
          teamId: proposal.teamId,
          teamCode: proposal.team?.code ?? null,
          technicians: proposal.technicians,
          durationDays: proposal.durationDays,
          motivation: proposal.motivation,
          note: proposal.note,
          createdAt: proposal.createdAt,
        }
      : null,
    recentComments: project.comments.map((c) => ({
      id: c.id,
      body: c.body,
      authorName: c.createdBy?.fullName ?? "Utente",
      createdAt: c.createdAt,
    })),
    official: {
      startDate: primaryVisible?.startDate ?? project.plannedStart,
      endDate: primaryVisible?.endDate ?? project.plannedEnd,
      teamId: primaryVisible?.teamId ?? project.assignedTeamId,
      teamCode: primaryVisible?.team.code ?? project.assignedTeam?.code ?? null,
      technicians: primaryVisible?.technicians ?? project.technicians,
      durationDays: primaryVisible?.durationDays ?? project.durationDays,
    },
    teams: teams.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      supplierId: t.supplierId,
      supplierName: t.supplier.name,
      defaultTechnicians: t.defaultTechnicians,
    })),
    suppliers,
    menus,
    activeAllocations: visibleAssignments.map((row) => ({
      id: row.id,
      teamId: row.teamId,
      teamCode: row.team.code,
      teamName: row.team.name,
      supplierId: row.team.supplierId,
      startDate: row.startDate,
      endDate: row.endDate,
      durationDays: row.durationDays,
      technicians: row.technicians,
      allocationKind: row.allocationKind,
      authorizedOverlap: row.authorizedOverlap,
    })),
    attachments: project.attachments
      .filter(
        (row) => !installer || installerCanSeeAttachment(row.visibility),
      )
      .map((row) => ({
        id: row.id,
        category: row.category,
        displayName: row.displayName,
        externalUrl: row.externalUrl,
        visibility: row.visibility,
        createdAt: row.createdAt,
        createdByName: row.createdBy?.fullName ?? null,
      })),
    attachmentConfig: {
      enabled: attachmentsEnabled,
      provider: attachmentProvider,
      canAddReference: canAddReference && !installer,
      deferredSharePoint,
    },
  };
}
