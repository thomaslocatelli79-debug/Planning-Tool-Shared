/**
 * Generazione PDF Scheda Operativa.
 *
 * EPHEMERAL: il PDF e' costruito solo in memoria (Buffer), streamato al client
 * e mai scritto su disco / public / database. Nessun file temporaneo residuo.
 */
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/guard";
import { can, canSeeProject } from "@/lib/domain/permissions";
import { isInstallerRole } from "@/lib/domain/enums";
import {
  buildSchedaPdfFilename,
  schedaPdfAllowsInternalNotes,
} from "@/lib/domain/scheda-pdf";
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
import { formatDay, formatRange } from "@/lib/utils/dates";
import {
  describeSchedaPdfFailure,
  renderSchedaPdfBuffer,
} from "@/lib/services/scheda-pdf-render";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const user = await getCurrentUser();
    if (!user || !can(user.role, "commesse.visualizza")) {
      return Response.json(
        { error: "Access denied." },
        { status: 403 },
      );
    }

    const { id } = await context.params;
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
            status: true,
          },
        },
        comments: {
          where: {
            deletedAt: null,
            ...(isInstallerRole(user.role)
              ? { visibility: "CONDIVISO_FORNITORE" as const }
              : {}),
          },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: { body: true, visibility: true },
        },
      },
    });

    if (
      !project ||
      !canSeeProject(
        { id: user.id, role: user.role, supplierId: user.supplierId },
        { supplierId: project.supplierId },
      )
    ) {
      return Response.json(
        { error: "Project not found or not accessible." },
        { status: 404 },
      );
    }

    const assignment = project.assignments[0] ?? null;
    const teamLabel = assignment?.team
      ? `${assignment.team.code} - ${assignment.team.name}`
      : project.assignedTeam
        ? `${project.assignedTeam.code} - ${project.assignedTeam.name}`
        : "Da assegnare";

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

    const allowInternal = schedaPdfAllowsInternalNotes(user.role);
    const noteInstaller = project.installerNote?.trim() || "—";

    const sections = [
      {
        title: "PLANNING",
        lines: [
          `Period: ${formatRange(assignment?.startDate ?? project.plannedStart, assignment?.endDate ?? project.plannedEnd)}`,
          `Duration: ${assignment?.durationDays ?? project.durationDays ?? "—"} days`,
          `Technicians: ${assignment?.technicians ?? project.technicians ?? "—"}`,
          `Crew: ${teamLabel}`,
          `Supplier: ${project.supplier?.name ?? "—"}`,
        ],
      },
      {
        title: "CUSTOMER",
        lines: [
          `Customer: ${project.customerName}`,
          `Communication: ${customerLabel}`,
        ],
      },
      {
        title: "ACCESS / H&S",
        lines: [
          `Access: ${labelForSchedaCode(SITE_ACCESS_OPTIONS, scheda.siteAccess) || "—"}`,
          `Documentation: ${labelForSchedaCode(HS_DOCS_OPTIONS, scheda.hsDocs) || "—"}`,
        ],
      },
      {
        title: "ELECTRICAL PREPARATION",
        lines: [
          labelsForCodes(ELECTRICAL_OPTIONS, scheda.electrical),
          scheda.electricalOther ? `Other: ${scheda.electricalOther}` : "",
        ].filter(Boolean),
      },
      {
        title: "CIVIL PREPARATION",
        lines: [
          labelsForCodes(CIVIL_OPTIONS, scheda.civil),
          scheda.civilOther ? `Other: ${scheda.civilOther}` : "",
        ].filter(Boolean),
      },
      {
        title: "OTHER WORKS",
        lines: [scheda.otherWorksNa ? "None / N/A" : scheda.otherWorks || "—"],
      },
      {
        title: "LIFTING EQUIPMENT",
        lines: [
          `Responsibility: ${labelForSchedaCode(LIFT_RESP_OPTIONS, scheda.liftResponsibility) || "—"}`,
          `Types: ${labelsForCodes(LIFT_TYPE_OPTIONS, scheda.liftTypes)}`,
          scheda.liftOther ? `Other: ${scheda.liftOther}` : "",
        ].filter(Boolean),
      },
      {
        title: "LOGISTICS",
        lines: [
          `Delivery: ${labelForSchedaCode(DELIVERY_OPTIONS, scheda.delivery) || "—"}`,
          `Unloading: ${labelForSchedaCode(UNLOADING_OPTIONS, scheda.unloading) || "—"}`,
        ],
      },
      {
        title: "INSTALLER NOTES",
        lines: [noteInstaller],
      },
      {
        title: "OPEN ISSUES",
        lines:
          project.issues.length === 0
            ? ["No open issues"]
            : project.issues.map(
                (i) =>
                  `[${i.severity}] ${i.category}: ${i.description.slice(0, 200)}`,
              ),
      },
      {
        title: "PLANNING STATUS",
        lines: [
          `Status: ${project.status}`,
          `Planning: ${project.planningStatus}`,
          `Forced planning: ${project.greenLightForced ? "Yes" : "No"}`,
        ],
      },
    ];

    if (allowInternal && project.comments.length > 0) {
      sections.push({
        title: "SHARED NOTES (latest)",
        lines: project.comments.map((c) => c.body.slice(0, 240)),
      });
    }

    const buffer = await renderSchedaPdfBuffer({
      titleLines: [
        `Code: ${project.code}`,
        `Customer: ${project.customerName}`,
        `Site: ${project.siteAddress}`,
        `City: ${project.city} (${project.province})`,
        `Title: ${project.title}`,
      ],
      sections,
      footer: `Generated on ${formatDay(new Date())} by ${user.fullName} · ephemeral document (not stored on the server)`,
    });

    const filename = buildSchedaPdfFilename(project.code);
    // Stream download in-memory — nessun persist su disco.
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[scheda-pdf]", error);
    return Response.json(
      {
        error: describeSchedaPdfFailure(error),
      },
      { status: 500 },
    );
  }
}
