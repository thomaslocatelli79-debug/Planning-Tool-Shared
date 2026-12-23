"use server";

/**
 * Azioni Customer Communication Engine.
 * NON invia email. NON integra Outlook/Graph/SMTP/OAuth.
 */
import { revalidatePath } from "next/cache";
import { requireActionUser, denyInstallerOperationalWrite } from "@/lib/auth/guard";
import { prisma } from "@/lib/db";
import {
  CUSTOMER_MAIL_MILESTONES,
  CUSTOMER_MAIL_AUDIT_ACTIONS,
  CUSTOMER_MAIL_EVENTS,
  NO_ELIGIBLE_CUSTOMER_MAIL_MESSAGE,
  statusOnGenerate,
  type CustomerMailEvent,
  type CustomerMailMilestone,
  type GeneratedCustomerMail,
} from "@/lib/domain/customer-mail";
import {
  generateDraftForProject,
  resetMasterTemplate,
  saveMasterTemplate,
  savePostSalesEmail,
} from "@/lib/services/customer-mail";
import {
  actionOk,
  AppError,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { getRequestIp } from "@/lib/request";
import { recordAudit } from "@/lib/services/audit";
import { assertProjectVisibleToUser } from "@/lib/security/scope";

function asMilestone(raw: string): CustomerMailMilestone | null {
  return CUSTOMER_MAIL_MILESTONES.includes(raw as CustomerMailMilestone)
    ? (raw as CustomerMailMilestone)
    : null;
}

export type PreparedCustomerMail = {
  eligible: CustomerMailMilestone[];
  suggested: CustomerMailMilestone | null;
  selected: CustomerMailMilestone | null;
  draft: GeneratedCustomerMail | null;
  mailSubject: string;
  mailBody: string;
  event: CustomerMailEvent;
  emptyMessage: string | null;
  projectCode: string;
};

function toWireDraft(draft: GeneratedCustomerMail): GeneratedCustomerMail {
  return {
    milestone: draft.milestone,
    subject: String(draft.subject ?? ""),
    body: String(draft.body ?? ""),
    recipientEmail: draft.recipientEmail,
    recipientAvailable: Boolean(draft.recipientAvailable),
    missing: [...draft.missing],
    warnings: [...draft.warnings],
    values: { ...draft.values },
  };
}

export async function prepareCustomerMailAction(
  _state: ActionResult<PreparedCustomerMail> | null,
  formData: FormData,
): Promise<ActionResult<PreparedCustomerMail>> {
  try {
    const user = await requireActionUser("contatto_cliente.registra");
    denyInstallerOperationalWrite(user);
    const projectId = String(formData.get("projectId") ?? "").trim();
    const requested = asMilestone(String(formData.get("milestone") ?? ""));
    const preferProblem = String(formData.get("preferProblem") ?? "") === "1";
    const includeAttachmentSentence =
      String(formData.get("includeAttachmentSentence") ?? "") === "1";
    if (!projectId) throw new AppError("Project not specified.");

    const project = await prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
      include: {
        issues: {
          where: { deletedAt: null },
          orderBy: { createdAt: "desc" },
        },
        planner: { select: { fullName: true } },
      },
    });
    if (!project) throw new AppError("Project not found.");
    await assertProjectVisibleToUser(user, project);

    const prepared = await generateDraftForProject({
      project,
      milestone: requested,
      preferProblem,
      includeAttachmentSentence,
    });

    if (!prepared.selected || !prepared.draft) {
      return actionOk(NO_ELIGIBLE_CUSTOMER_MAIL_MESSAGE, {
        eligible: [],
        suggested: null,
        selected: null,
        draft: null,
        mailSubject: "",
        mailBody: "",
        event: statusOnGenerate(),
        emptyMessage: NO_ELIGIBLE_CUSTOMER_MAIL_MESSAGE,
        projectCode: project.code,
      });
    }

    const draft = toWireDraft(prepared.draft);

    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: CUSTOMER_MAIL_AUDIT_ACTIONS.GENERATE,
      entity: "Project",
      entityId: project.id,
      entityLabel: project.code,
      summary: `Bozza mail cliente generata (${prepared.selected})`,
      details: {
        projectId: project.id,
        milestone: prepared.selected,
        event: CUSTOMER_MAIL_EVENTS.GENERATED,
      },
      ip: await getRequestIp(),
    });

    return actionOk("Draft generated. No email was sent.", {
      eligible: prepared.eligible,
      suggested: prepared.suggested,
      selected: prepared.selected,
      draft,
      mailSubject: draft.subject,
      mailBody: draft.body,
      event: statusOnGenerate(),
      emptyMessage: null,
      projectCode: project.code,
    });
  } catch (error) {
    return toActionResult(error);
  }
}

export async function copyCustomerMailAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("contatto_cliente.registra");
    denyInstallerOperationalWrite(user);
    const projectId = String(formData.get("projectId") ?? "").trim();
    const milestone = asMilestone(String(formData.get("milestone") ?? ""));
    const part = String(formData.get("part") ?? "all");
    if (!projectId || !milestone) throw new AppError("Copy details are incomplete.");

    const project = await prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
      select: { id: true, code: true, supplierId: true },
    });
    if (!project) throw new AppError("Project not found.");
    await assertProjectVisibleToUser(user, project);

    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: CUSTOMER_MAIL_AUDIT_ACTIONS.COPY,
      entity: "Project",
      entityId: project.id,
      entityLabel: project.code,
      summary: `Bozza mail cliente copiata (${milestone}, ${part})`,
      details: {
        projectId: project.id,
        milestone,
        part,
        event: "COPIATA",
      },
      ip: await getRequestIp(),
    });

    return actionOk("Copied to the clipboard. No email was sent.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function markCustomerMailSentAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("contatto_cliente.registra");
    denyInstallerOperationalWrite(user);
    const projectId = String(formData.get("projectId") ?? "").trim();
    const milestone = asMilestone(String(formData.get("milestone") ?? ""));
    if (!projectId || !milestone) throw new AppError("Details are incomplete.");

    const project = await prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
      select: { id: true, code: true, supplierId: true },
    });
    if (!project) throw new AppError("Project not found.");
    await assertProjectVisibleToUser(user, project);

    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: CUSTOMER_MAIL_AUDIT_ACTIONS.MARK_SENT,
      entity: "Project",
      entityId: project.id,
      entityLabel: project.code,
      summary: `Mail cliente segnata come inviata manualmente (${milestone})`,
      details: {
        projectId: project.id,
        milestone,
        event: "INVIATA",
        channel: "MANUALE",
      },
      ip: await getRequestIp(),
    });

    revalidatePath("/planning");
    return actionOk("Marked as sent manually. The system did not send any email.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function saveCustomerMailTemplateAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("personalizzazione.gestisci");
    denyInstallerOperationalWrite(user);
    const milestone = asMilestone(String(formData.get("milestone") ?? ""));
    if (!milestone) throw new AppError("The template milestone is not valid.");
    const subject = String(formData.get("subject") ?? "");
    const intro = String(formData.get("intro") ?? "");
    const main = String(formData.get("main") ?? "");
    const closing = String(formData.get("closing") ?? "");
    const body = String(formData.get("body") ?? "");
    if (subject.length > 500) {
      throw new AppError("Subject is too long (max 500).");
    }
    if (intro.length > 8000 || main.length > 8000 || closing.length > 8000) {
      throw new AppError("A template section is too long (max 8000).");
    }
    if (body.length > 12000) {
      throw new AppError("Body is too long (max 12000).");
    }

    await saveMasterTemplate({
      milestone,
      subject,
      intro,
      main,
      closing,
      body,
      userId: user.id,
    });

    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: CUSTOMER_MAIL_AUDIT_ACTIONS.TEMPLATE_SAVE,
      entity: "AppSetting",
      entityLabel: milestone,
      summary: `Master template mail cliente aggiornato (${milestone})`,
      details: { milestone, actor: user.fullName },
      ip: await getRequestIp(),
    });

    revalidatePath("/personalizzazione");
    revalidatePath("/impostazioni");
    return actionOk("Master template saved.");
  } catch (error) {
    return toActionResult(error);
  }
}

export async function savePostSalesEmailAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("personalizzazione.gestisci");
    denyInstallerOperationalWrite(user);
    const value = String(formData.get("postSalesEmail") ?? "");
    if (value.trim().length > 160) {
      throw new AppError("The email address is too long (max 160).");
    }
    await savePostSalesEmail({ value, userId: user.id });
    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: CUSTOMER_MAIL_AUDIT_ACTIONS.TEMPLATE_SAVE,
      entity: "AppSetting",
      entityLabel: "POST_SALES_EMAIL",
      summary: "Email assistenza post vendita aggiornata",
      details: { actor: user.fullName, empty: value.trim().length === 0 },
      ip: await getRequestIp(),
    });
    revalidatePath("/personalizzazione");
    return actionOk(
      value.trim()
        ? "Post-sales support email saved."
        : "Post-sales support email removed.",
    );
  } catch (error) {
    return toActionResult(error);
  }
}

export async function resetCustomerMailTemplateAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("personalizzazione.gestisci");
    denyInstallerOperationalWrite(user);
    const milestone = asMilestone(String(formData.get("milestone") ?? ""));
    if (!milestone) throw new AppError("The template milestone is not valid.");

    await resetMasterTemplate(milestone, user.id);

    await recordAudit(prisma, {
      userId: user.id,
      userLabel: user.fullName,
      action: CUSTOMER_MAIL_AUDIT_ACTIONS.TEMPLATE_RESET,
      entity: "AppSetting",
      entityLabel: milestone,
      summary: `Master template mail cliente ripristinato (${milestone})`,
      details: { milestone, actor: user.fullName },
      ip: await getRequestIp(),
    });

    revalidatePath("/personalizzazione");
    revalidatePath("/impostazioni");
    return actionOk("Master template restored to the default.");
  } catch (error) {
    return toActionResult(error);
  }
}
