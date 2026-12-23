import { describe, expect, it } from "vitest";
import {
  causeCreatesIssue,
  getReplanningCause,
} from "@/lib/domain/replanning";
import {
  shouldPreserveLifecycle,
  statusAfterLastAllocationRemoved,
  getRemovePlanningReason,
} from "@/lib/domain/planning-allocation";
import { resolveCompanyApplyPlanOutcome } from "@/lib/domain/operational-labels";
import {
  validateAttachmentReference,
  validateExternalAttachmentUrl,
  installerCanSeeAttachment,
  isBlockedAttachmentExtension,
} from "@/lib/domain/attachments";
import {
  assertNoOverlappingHolds,
  canAuthorizeAssignmentOverlap,
  findOverlappingHold,
  type CapacityHold,
} from "@/lib/services/capacity-guard";
import { runPlanningChecks, type CheckContext } from "@/lib/domain/conflicts";
import { computeReadiness, READINESS_TEMPLATE } from "@/lib/domain/readiness";
import { changePlanningSchema, removePlanningSchema } from "@/lib/validation/schemas";
import { computeKpi, type KpiIssue, type KpiProject } from "@/lib/domain/kpi";
import { can, installerMayMutate } from "@/lib/domain/permissions";
import { denyInstallerOperationalWrite, type CurrentUser } from "@/lib/auth/guard";
import { PermissionError } from "@/lib/errors";

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function hold(partial: Partial<CapacityHold> & Pick<CapacityHold, "projectId" | "projectCode">): CapacityHold {
  return {
    plannerLabel: null,
    startDate: day("2026-08-20"),
    endDate: day("2026-08-20"),
    kind: "ASSEGNAZIONE",
    ...partial,
  };
}

describe("post-beta allocation / MOVE lifecycle", () => {
  it("A — preplanning MOVE preserves PREPIANIFICATA, no confirmedAt", () => {
    expect(
      shouldPreserveLifecycle({
        isPreplanning: true,
        planningStatus: "PREPIANIFICATA",
        projectStatus: "DA_COMPLETARE",
      }),
    ).toBe(true);
    const out = resolveCompanyApplyPlanOutcome({
      confirmedByCompany: true,
      currentStatus: "DA_COMPLETARE",
      greenLight: false,
      isPreplanning: true,
      currentPlanningStatus: "PREPIANIFICATA",
      preserveLifecycle: true,
    });
    expect(out.planningStatus).toBe("PREPIANIFICATA");
    expect(out.status).toBe("DA_COMPLETARE");
    expect(out.setConfirmedAt).toBe(false);
  });

  it("B — confirmed MOVE does not grant Green Light", () => {
    const out = resolveCompanyApplyPlanOutcome({
      confirmedByCompany: true,
      currentStatus: "CONFERMATA",
      greenLight: false,
      preserveLifecycle: false,
    });
    expect(out.status).toBe("CONFERMATA");
    expect(out.status).not.toBe("GREEN_LIGHT");
  });

  it("refinement causes do not create Issues or Return/Snag", () => {
    expect(causeCreatesIssue("AFFINAMENTO_PREPLANNING")).toBe(false);
    expect(causeCreatesIssue("AGGIUNTA_RISORSA")).toBe(false);
    expect(causeCreatesIssue("UNIONE_STESSO_GIORNO")).toBe(false);
    expect(causeCreatesIssue("METEO")).toBe(true);
    expect(getReplanningCause("AFFINAMENTO_PREPLANNING")?.label).toBe(
      "Preplanning refinement / date to be redefined",
    );
  });
});

describe("post-beta capacity merge", () => {
  const holds: CapacityHold[] = [
    hold({ projectId: "p-a", projectCode: "COM-A" }),
  ];

  it("E — without merge, same team/day remains a hard overlap", () => {
    const hit = findOverlappingHold(
      { projectId: "p-b", startDate: day("2026-08-20"), endDate: day("2026-08-20") },
      holds,
    );
    expect(hit?.projectCode).toBe("COM-A");
    expect(canAuthorizeAssignmentOverlap("ASSEGNAZIONE")).toBe(true);
    expect(canAuthorizeAssignmentOverlap("INDISPONIBILITA")).toBe(false);
  });

  it("D — authorized overlap group is not an invariant violation", () => {
    expect(() =>
      assertNoOverlappingHolds([
        hold({
          projectId: "p-a",
          projectCode: "COM-A",
          overlapGroupId: "g1",
        }),
        hold({
          projectId: "p-b",
          projectCode: "COM-B",
          overlapGroupId: "g1",
        }),
      ]),
    ).not.toThrow();
  });

  it("unauthorized overlap still throws invariant", () => {
    expect(() =>
      assertNoOverlappingHolds([
        hold({ projectId: "p-a", projectCode: "COM-A" }),
        hold({ projectId: "p-b", projectCode: "COM-B" }),
      ]),
    ).toThrow(/Overlap/);
  });

  it("same-day merge turns DOPPIA_ASSEGNAZIONE into AVVISO, not BLOCCO", () => {
    const readiness = computeReadiness(
      READINESS_TEMPLATE.map((template) => ({
        code: template.code,
        label: template.label,
        state: "VERDE" as const,
        isBlocking: template.isBlocking,
        responsibility: template.defaultResponsibility,
      })),
    );
    const ctx: CheckContext = {
      candidate: {
        teamId: "t1",
        startDate: day("2026-08-20"),
        endDate: day("2026-08-20"),
        technicians: 2,
        durationDays: 1,
      },
      project: {
        id: "p-b",
        code: "COM-B",
        priority: "NORMALE",
        status: "CONFERMATA",
        planningStatus: "CONFERMATA",
        greenLight: false,
        earliestDate: null,
        latestDate: null,
        province: "MI",
        macroArea: "NORD",
        city: "Milano",
      },
      team: {
        id: "t1",
        code: "SQ1",
        name: "Squadra 1",
        defaultTechnicians: 2,
        isActive: true,
        province: "MI",
        macroArea: "NORD",
      },
      readiness,
      readinessItems: READINESS_TEMPLATE.map((t) => ({
        code: t.code,
        label: t.label,
        state: "VERDE",
        isBlocking: t.isBlocking,
      })),
      lifts: [],
      availabilities: [],
      otherAssignments: [
        {
          projectId: "p-a",
          projectCode: "COM-A",
          projectCity: "Milano",
          projectProvince: "MI",
          teamId: "t1",
          startDate: day("2026-08-20"),
          endDate: day("2026-08-20"),
        },
      ],
      allowSameDayMerge: true,
    };
    const checks = runPlanningChecks(ctx);
    const overlap = checks.find((c) => c.code === "DOPPIA_ASSEGNAZIONE");
    expect(overlap?.severity).toBe("AVVISO");
  });
});

describe("post-beta remove from planning", () => {
  it("F — confirmed project becomes DA_COMPLETARE, not deleted", () => {
    expect(statusAfterLastAllocationRemoved("CONFERMATA")).toBe("DA_COMPLETARE");
    expect(statusAfterLastAllocationRemoved("GREEN_LIGHT")).toBe("DA_COMPLETARE");
    expect(statusAfterLastAllocationRemoved("IN_CORSO")).toBe("IN_CORSO");
    expect(getRemovePlanningReason("DATA_DA_RIDEFINIRE")?.label).toMatch(/redefined/i);
  });

  it("remove schema does not require long free text", () => {
    const parsed = removePlanningSchema.safeParse({
      projectId: "p1",
      reasonCode: "CLIENTE_HA_RINVIATO",
    });
    expect(parsed.success).toBe(true);
  });
});

describe("post-beta attachments", () => {
  it("O — rejects local/public/executable and non-https", () => {
    expect(validateExternalAttachmentUrl("javascript:alert(1)").ok).toBe(false);
    expect(validateExternalAttachmentUrl("file:///c:/secret.pdf").ok).toBe(false);
    expect(validateExternalAttachmentUrl("http://intranet/doc.pdf").ok).toBe(false);
    expect(isBlockedAttachmentExtension("exe")).toBe(true);
    expect(
      validateAttachmentReference({
        displayName: "payload.exe",
        externalUrl: "https://contoso.sharepoint.com/file.exe",
        category: "ALTRO",
        visibility: "INTERNO",
      }).ok,
    ).toBe(false);
    expect(
      validateAttachmentReference({
        displayName: "rilievo.pdf",
        externalUrl: "https://contoso.sharepoint.com/sites/docs/rilievo.pdf",
        category: "RILIEVO",
        visibility: "INTERNO",
      }).ok,
    ).toBe(true);
  });

  it("installer cannot see INTERNO attachments", () => {
    expect(installerCanSeeAttachment("INTERNO")).toBe(false);
    expect(installerCanSeeAttachment("CONDIVISIBILE_INSTALLATORE")).toBe(true);
  });
});

describe("post-beta KPI no double count", () => {
  it("L — one Issue counted once; Return/Snag counted from visits", () => {
    const projects: KpiProject[] = [
      {
        id: "p1",
        code: "COM-1",
        status: "CONFERMATA",
        priority: "NORMALE",
        macroArea: "NORD",
        plannerId: null,
        plannerName: null,
        teamId: "t1",
        teamName: "SQ1",
        plannedStart: day("2026-08-20"),
        plannedEnd: day("2026-08-20"),
        durationDays: 1,
        actualStart: null,
        actualEnd: null,
        actualDays: null,
        finalOutcome: null,
        greenLight: false,
        greenLightAt: null,
        firstProposalAt: null,
        confirmedAt: null,
        revisionCount: 0,
        postponementCount: 0,
        readinessPercent: 0,
        blockingCount: 0,
        blockingResponsibility: null,
      },
    ];
    const issues: KpiIssue[] = [
      {
        id: "i1",
        category: "MATERIALE_MANCANTE",
        severity: "MEDIA",
        status: "APERTO",
        impactsPlanning: true,
        responsibility: "AZIENDA",
        planningImpact: "RITORNO",
        followUpType: "RITORNO",
      },
    ];
    const result = computeKpi({
      projects,
      issues,
      teams: [{ teamId: "t1", teamName: "SQ1", capacityDays: 20 }],
      periodStart: day("2026-08-01"),
      periodEnd: day("2026-08-31"),
      returnVisits: [
        { id: "r1", type: "RITORNO", issueId: "i1" },
        { id: "s1", type: "SNAG", issueId: null },
      ],
    });
    expect(result.problemCount).toBe(1);
    expect(result.problemsCausingReturn).toBe(1);
    expect(result.returnsCount).toBe(1);
    expect(result.snagCount).toBe(1);
    expect(result.issuesByCategory).toHaveLength(1);
  });
});

describe("post-beta installer security", () => {
  it("N — installer cannot mutate official planning/problems/returns", () => {
    expect(can("INSTALLATORE", "pianificazione.modifica")).toBe(false);
    expect(can("INSTALLATORE", "ritorni.gestisci")).toBe(false);
    expect(can("INSTALLATORE", "problemi.crea")).toBe(false);
    expect(can("INSTALLATORE_USER", "commesse.modifica")).toBe(false);
    expect(installerMayMutate("pianificazione.modifica")).toBe(false);
    const installer: CurrentUser = {
      id: "u1",
      email: "i@test",
      username: "i",
      fullName: "Inst",
      role: "INSTALLATORE",
      supplierId: "s1",
      supplierName: "Alfa",
      mustChangePassword: false,
      sessionId: "s",
    };
    expect(() => denyInstallerOperationalWrite(installer)).toThrow(PermissionError);
  });
});

describe("post-beta changePlanning schema", () => {
  it("accepts MOVE / ADD_RESOURCE / SAME_DAY_MERGE without DIGITA CAMBIA", () => {
    const move = changePlanningSchema.safeParse({
      projectId: "p1",
      teamId: "t1",
      startDate: "2026-09-01",
      endDate: "2026-09-01",
      reasonCode: "AFFINAMENTO_PREPLANNING",
      allocationMode: "MOVE",
    });
    expect(move.success).toBe(true);
    const add = changePlanningSchema.safeParse({
      projectId: "p1",
      teamId: "t1",
      startDate: "2026-09-01",
      durationDays: 1,
      reasonCode: "AGGIUNTA_RISORSA",
      allocationMode: "ADD_RESOURCE",
    });
    expect(add.success).toBe(true);
  });
});
