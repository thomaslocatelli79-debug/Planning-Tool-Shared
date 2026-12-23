"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireActionUser, denyInstallerOperationalWrite } from "@/lib/auth/guard";
import {
  actionOk,
  toActionResult,
  type ActionResult,
} from "@/lib/errors";
import { recordAudit } from "@/lib/services/audit";
import {
  isCompanyLiftResponsibility,
  isLiftNotRequired,
  isSchedaOperativaComplete,
  listSchedaOperativaGaps,
  mapAccessToSimplified,
  mapDeliveryToMaterial,
  schedaCompletionPercent,
} from "@/lib/domain/scheda-operativa";
import { loadProjectForUser } from "@/lib/services/project-access";
import { formToObject, requiredChoice } from "@/lib/validation/schemas";
import { z } from "zod";

const schema = z.object({
  projectId: requiredChoice("Project"),
  siteAccess: requiredChoice("Accesso in sito"),
  hsDocs: requiredChoice("Documentazione sicurezza"),
  electrical: z.union([z.string(), z.array(z.string())]).optional(),
  electricalOther: z.string().optional().nullable(),
  civil: z.union([z.string(), z.array(z.string())]).optional(),
  civilOther: z.string().optional().nullable(),
  otherWorks: z.string().optional().nullable(),
  otherWorksNa: z.preprocess(
    (v) => v === "on" || v === "true" || v === true || v === "1",
    z.boolean(),
  ),
  delivery: requiredChoice("Consegna materiale"),
  unloading: requiredChoice("Scarico materiale"),
  liftResponsibility: requiredChoice("Responsabilita' mezzi di sollevamento"),
  liftTypes: z.union([z.string(), z.array(z.string())]).optional(),
  liftOther: z.string().optional().nullable(),
  liftOnSiteStatus: z.string().optional().nullable(),
});

function asArray(value: string | string[] | undefined): string[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

export async function saveSchedaOperativaAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireActionUser("readiness.aggiorna");
    denyInstallerOperationalWrite(user);
    const raw = formToObject(formData);
    // Multi checkbox: FormData.getAll
    const electrical = formData.getAll("electrical").map(String);
    const civil = formData.getAll("civil").map(String);
    const liftTypes = formData.getAll("liftTypes").map(String);
    const data = schema.parse({
      ...raw,
      electrical,
      civil,
      liftTypes,
    });

    const input = {
      siteAccess: data.siteAccess,
      hsDocs: data.hsDocs,
      electrical: asArray(data.electrical),
      electricalOther: data.electricalOther,
      civil: asArray(data.civil),
      civilOther: data.civilOther,
      otherWorks: data.otherWorksNa ? "Nessuna" : (data.otherWorks ?? ""),
      otherWorksNa: data.otherWorksNa,
      delivery: data.delivery,
      unloading: data.unloading,
      liftResponsibility: data.liftResponsibility,
      liftTypes: asArray(data.liftTypes),
      liftOther: data.liftOther,
      liftOnSiteStatus: isCompanyLiftResponsibility(data.liftResponsibility)
        ? data.liftOnSiteStatus || "DA_VERIFICARE"
        : "DA_VERIFICARE",
    };

    const gaps = listSchedaOperativaGaps(input);
    // Isolamento fornitore: stessi gate di readiness/planning (anti-IDOR).
    const project = await loadProjectForUser(user, data.projectId);

    // Salvataggio consentito anche con alert (es. accesso in attesa):
    // READY solo se nessun gap.
    const complete = isSchedaOperativaComplete(input);
    const percent = schedaCompletionPercent(input);

    await prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id: project.id },
        data: {
          hsSiteAccessStatus: input.siteAccess,
          hsDocsStatus: input.hsDocs,
          electricalPreparationsJson: input.electrical,
          electricalOtherText: input.electrical.includes("ALTRO")
            ? input.electricalOther?.trim() || null
            : null,
          civilPreparationsJson: input.civil,
          civilOtherText: input.civil.includes("ALTRO")
            ? input.civilOther?.trim() || null
            : null,
          otherWorksNote: input.otherWorks.trim() || null,
          deliveryStatus: input.delivery,
          unloadingStatus: input.unloading,
          liftingResponsibility: input.liftResponsibility,
          liftingEquipmentTypesJson: isLiftNotRequired(input.liftResponsibility)
            ? []
            : input.liftTypes,
          liftingOtherText:
            input.liftTypes.includes("ALTRO") &&
            !isLiftNotRequired(input.liftResponsibility)
              ? input.liftOther?.trim() || null
              : null,
          liftingEquipmentOnSiteStatus: input.liftOnSiteStatus || "DA_VERIFICARE",
          // Sync verso Scheda di lavoro / campi legacy
          simplifiedAccessHsStatus: mapAccessToSimplified(input.siteAccess),
          unloadingResponsibility: input.unloading,
          materialStatus: mapDeliveryToMaterial(input.delivery),
          simplifiedReadinessResult: complete ? "READY" : "TO_VERIFY",
          readinessStatus: complete ? "PRONTA" : "DA_VERIFICARE",
          readinessPercent: percent,
          blockingCount: complete ? 0 : gaps.length,
        },
      });

      // Allinea checklist storica: se Scheda operativa completa → voci chiuse
      if (complete) {
        await tx.readinessItem.updateMany({
          where: { projectId: project.id, deletedAt: null },
          data: { state: "VERDE" },
        });
      }

      await recordAudit(tx, {
        userId: user.id,
        userLabel: user.fullName,
        action: "SCHEDA_OPERATIVA",
        entity: "Project",
        entityId: project.id,
        entityLabel: project.code,
        summary: complete
          ? `Operational Sheet completed for ${project.code}`
          : `Operational Sheet updated for ${project.code}`,
      });
    });

    revalidatePath(`/commesse/${project.id}`);
    revalidatePath("/planning");
    revalidatePath("/da-fare");
    revalidatePath("/commesse");
    if (complete) {
      return actionOk("Operational Sheet complete. Check and Planning updated.");
    }
    return actionOk(
      `Sheet saved. Open alerts: ${gaps.map((g) => g.label).join("; ")}.`,
    );
  } catch (error) {
    return toActionResult(error);
  }
}
