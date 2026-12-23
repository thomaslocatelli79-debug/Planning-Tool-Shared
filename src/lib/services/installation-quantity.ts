/**
 * Confirmed installed quantities. This module does not read or write planned
 * quantities, and it does not change project, visit, planning, or KPI state.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { isInstallerRole, isRole, type Role } from "@/lib/domain/enums";
import { can } from "@/lib/domain/permissions";
import {
  AppError,
  ConcurrencyError,
  NotFoundError,
  PermissionError,
} from "@/lib/errors";
import { recordAudit } from "@/lib/services/audit";
import { parseDateInput } from "@/lib/utils/dates";
import type {
  InstallationContractorChoice,
  InstallationFormContext,
  InstallationProductChoice,
} from "@/lib/domain/installation-quantity";

export type {
  InstallationContractorChoice,
  InstallationFormContext,
  InstallationProductChoice,
};

const MAX_QUANTITY = 10000;
const SOURCES = ["COMPLETION", "RETURN_VISIT"] as const;

export type InstallationSource = (typeof SOURCES)[number];

export type InstallationActor = {
  id: string;
  fullName: string;
  role: string;
};

export type InstallationLineInput = {
  productCode: string;
  quantity: number;
  supplierId?: string | null;
};

export type RecordInstallationInput = {
  projectId: string;
  source: InstallationSource;
  returnVisitId?: string | null;
  submissionKey: string;
  occurredAt: Date;
  lines: InstallationLineInput[];
  note?: string | null;
  confirmedPerformed: boolean;
};

type Tx = Prisma.TransactionClient;

function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "_");
}

function calendarDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function assertQuantity(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY) {
    throw new AppError("Installed quantity must be a whole number from 0 to 10000.");
  }
}

function assertOccurredAt(occurredAt: Date): void {
  if (Number.isNaN(occurredAt.getTime())) {
    throw new AppError("The installation date is not valid.");
  }
  if (calendarDay(occurredAt) > calendarDay(new Date())) {
    throw new AppError("The installation date cannot be in the future.");
  }
}

function authorize(actor: InstallationActor, source: InstallationSource): void {
  if (!isRole(actor.role)) throw new PermissionError();
  if (isInstallerRole(actor.role)) {
    throw new PermissionError(
      "The Installer can only view records and send proposals or shared notes.",
    );
  }
  const permission = source === "RETURN_VISIT" ? "ritorni.gestisci" : "avanzamento.aggiorna";
  if (!can(actor.role as Role, permission)) throw new PermissionError();
}

async function lockProject(tx: Tx, projectId: string): Promise<void> {
  const locked = await tx.$executeRawUnsafe(
    'UPDATE "Project" SET "version" = "version" WHERE "id" = ?',
    projectId,
  );
  if (locked !== 1) throw new NotFoundError("Project not found.");
}

async function contractorIds(tx: Tx, projectId: string): Promise<Set<string>> {
  const project = await tx.project.findFirst({
    where: { id: projectId, deletedAt: null },
    select: { supplierId: true },
  });
  if (!project) throw new NotFoundError("Project not found.");
  const ids = new Set<string>();
  if (project.supplierId) ids.add(project.supplierId);
  const assignments = await tx.planningAssignment.findMany({
    where: { projectId, deletedAt: null },
    select: { team: { select: { supplierId: true, supplier: { select: { deletedAt: true } } } } },
  });
  for (const assignment of assignments) {
    if (assignment.team.supplier.deletedAt == null) ids.add(assignment.team.supplierId);
  }
  const visits = await tx.returnVisit.findMany({
    where: { projectId, deletedAt: null },
    select: {
      supplierId: true,
      supplier: { select: { deletedAt: true } },
      team: { select: { supplierId: true, supplier: { select: { deletedAt: true } } } },
    },
  });
  for (const visit of visits) {
    if (visit.supplierId && visit.supplier?.deletedAt == null) ids.add(visit.supplierId);
    if (visit.team && visit.team.supplier.deletedAt == null) ids.add(visit.team.supplierId);
  }
  const active = await tx.supplier.findMany({
    where: { id: { in: [...ids] }, deletedAt: null },
    select: { id: true },
  });
  return new Set(active.map((supplier) => supplier.id));
}

function resolveSupplier(candidates: Set<string>, requested: string | null | undefined): string {
  if (candidates.size === 0) {
    throw new AppError("This project has no installation contractor to attribute.");
  }
  if (!requested) {
    const [only] = [...candidates];
    if (candidates.size === 1 && only) return only;
    throw new AppError("Choose the installation contractor. More than one company is on this project.");
  }
  if (!candidates.has(requested)) {
    throw new AppError("The selected company is not an installation contractor on this project.");
  }
  return requested;
}

async function snapshotLabel(
  tx: Tx,
  projectId: string,
  productCode: string,
): Promise<string> {
  const option = await tx.configOption.findFirst({
    where: { category: "PRODUCT_TYPE", code: productCode, deletedAt: null },
    select: { label: true, isActive: true },
  });
  const planned = await tx.projectProductLine.findFirst({
    where: {
      category: productCode,
      technicalData: { projectId },
    },
    select: { description: true },
  });
  const previous = await tx.installationQuantity.findFirst({
    where: { projectId, productCode },
    select: { productLabel: true },
  });
  const onProject = planned != null || previous != null;
  if (!option && !onProject) {
    throw new AppError("The product code is not available for this project.");
  }
  if (option && !option.isActive && !onProject) {
    throw new AppError("The product code is not available for this project.");
  }
  return option?.label || planned?.description || previous?.productLabel || productCode;
}

export async function activeInstalledQuantity(
  projectId: string,
  productCode?: string,
  supplierId?: string,
): Promise<number> {
  const rows = await prisma.installationQuantity.aggregate({
    where: {
      projectId,
      deletedAt: null,
      ...(productCode ? { productCode } : {}),
      ...(supplierId ? { supplierId } : {}),
    },
    _sum: { quantity: true },
  });
  return rows._sum.quantity ?? 0;
}

export async function recordInstallationQuantities(
  input: RecordInstallationInput,
  actor: InstallationActor,
): Promise<{ ids: string[] }> {
  return prisma.$transaction((tx) => recordInstallationQuantitiesInTx(tx, input, actor));
}

export async function recordInstallationQuantitiesInTx(
  tx: Tx,
  input: RecordInstallationInput,
  actor: InstallationActor,
): Promise<{ ids: string[] }> {
  authorize(actor, input.source);
  if (!SOURCES.includes(input.source)) {
    throw new AppError("The installation source is not valid.");
  }
  const submissionKey = input.submissionKey.trim();
  if (!submissionKey) throw new AppError("The submission identity is missing.");
  assertOccurredAt(input.occurredAt);
  if (input.lines.length > 0 && !input.confirmedPerformed) {
    throw new AppError("Confirm that these quantities are work already carried out.");
  }
  if (input.source === "RETURN_VISIT" && !input.returnVisitId) {
    throw new AppError("A return visit is required for this installation record.");
  }
  if (input.source === "COMPLETION" && input.returnVisitId) {
    throw new AppError("A completion record cannot be attached to a return visit.");
  }

  const lines = input.lines.map((line) => {
    assertQuantity(line.quantity);
    return {
      productCode: normalizeCode(line.productCode),
      quantity: line.quantity,
      supplierId: line.supplierId?.trim() || null,
    };
  });
  const seen = new Set<string>();
  for (const line of lines) {
    const key = `${line.productCode}:${line.supplierId ?? ""}`;
    if (seen.has(key)) throw new AppError("The same product and contractor was submitted twice.");
    seen.add(key);
  }

  return (async () => {
    await lockProject(tx, input.projectId);
    const candidates = await contractorIds(tx, input.projectId);
    if (input.source === "RETURN_VISIT") {
      const visit = await tx.returnVisit.findFirst({
        where: { id: input.returnVisitId ?? "", deletedAt: null },
      });
      if (!visit || visit.projectId !== input.projectId) {
        throw new NotFoundError("Return visit not found.");
      }
      if (visit.status === "ANNULLATO") {
        throw new AppError("Quantities cannot be recorded on a cancelled return visit.");
      }
    }

    const prepared = [];
    for (const line of lines) {
      prepared.push({
        ...line,
        supplierId: resolveSupplier(candidates, line.supplierId),
        productLabel: await snapshotLabel(tx, input.projectId, line.productCode),
      });
    }

    const existing = await tx.installationQuantity.findMany({
      where: { submissionKey },
    });
    if (existing.length > 0) {
      const same = prepared.every((line) =>
        existing.some(
          (row) =>
            row.productCode === line.productCode &&
            row.supplierId === line.supplierId &&
            row.quantity === line.quantity &&
            row.source === input.source &&
            row.projectId === input.projectId,
        ),
      );
      if (!same || existing.length !== prepared.length) {
        throw new AppError("This submission was already recorded with different quantities.");
      }
      return { ids: existing.map((row) => row.id) };
    }
    if (prepared.length === 0) return { ids: [] };

    if (input.source === "COMPLETION") {
      for (const line of prepared) {
        const activeProduct = await tx.installationQuantity.findFirst({
          where: {
            projectId: input.projectId,
            productCode: line.productCode,
            source: "COMPLETION",
            deletedAt: null,
            submissionKey: { not: submissionKey },
          },
          select: { id: true },
        });
        if (activeProduct) {
          throw new AppError(
            "An active completion quantity is already recorded for this product.",
          );
        }
      }
    }

    const created = [];
    for (const line of prepared) {
      created.push(
        await tx.installationQuantity.create({
          data: {
            projectId: input.projectId,
            supplierId: line.supplierId,
            productCode: line.productCode,
            productLabel: line.productLabel,
            quantity: line.quantity,
            occurredAt: input.occurredAt,
            source: input.source,
            returnVisitId: input.returnVisitId ?? null,
            submissionKey,
            recordedById: actor.id,
            note: input.note ?? null,
          },
        }),
      );
    }
    await recordAudit(tx, {
      userId: actor.id,
      userLabel: actor.fullName,
      action: "INSTALLATION_QUANTITY_RECORDED",
      entity: "InstallationQuantity",
      entityId: created[0]?.id,
      entityLabel: input.projectId,
      summary: `Recorded ${created.length} installed quantity row(s)`,
      details: {
        source: input.source,
        submissionKey,
        returnVisitId: input.returnVisitId ?? null,
        rows: created.map((row) => ({
          id: row.id,
          productCode: row.productCode,
          quantity: row.quantity,
          supplierId: row.supplierId,
        })),
      },
    });
    return { ids: created.map((row) => row.id) };
  })();
}

export async function correctInstallationQuantity(
  input: {
    id: string;
    quantity: number;
    submissionKey: string;
    occurredAt?: Date;
    note?: string | null;
  },
  actor: InstallationActor,
): Promise<{ id: string }> {
  assertQuantity(input.quantity);
  const submissionKey = input.submissionKey.trim();
  if (!submissionKey) throw new AppError("The submission identity is missing.");
  if (input.occurredAt) assertOccurredAt(input.occurredAt);

  return prisma.$transaction(async (tx) => {
    const current = await tx.installationQuantity.findUnique({ where: { id: input.id } });
    if (!current) throw new NotFoundError("Installation quantity not found.");
    authorize(actor, current.source as InstallationSource);
    await lockProject(tx, current.projectId);
    if (input.occurredAt) assertOccurredAt(input.occurredAt);

    const replay = await tx.installationQuantity.findFirst({
      where: { submissionKey, supersedesId: current.id },
    });
    if (replay) return { id: replay.id };

    const nextOccurredAt = input.occurredAt ?? current.occurredAt;
    const nextNote = input.note ?? null;
    if (
      input.quantity === current.quantity &&
      calendarDay(nextOccurredAt) === calendarDay(current.occurredAt) &&
      (nextNote ?? "") === (current.note ?? "")
    ) {
      throw new AppError("No changes were made.");
    }

    const replaced = await tx.installationQuantity.updateMany({
      where: { id: current.id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (replaced.count !== 1) throw new ConcurrencyError();

    const created = await tx.installationQuantity.create({
      data: {
        projectId: current.projectId,
        supplierId: current.supplierId,
        productCode: current.productCode,
        productLabel: current.productLabel,
        quantity: input.quantity,
        occurredAt: input.occurredAt ?? current.occurredAt,
        source: current.source,
        returnVisitId: current.returnVisitId,
        submissionKey,
        supersedesId: current.id,
        recordedById: actor.id,
        note: input.note ?? null,
      },
    });
    await recordAudit(tx, {
      userId: actor.id,
      userLabel: actor.fullName,
      action: "INSTALLATION_QUANTITY_CORRECTED",
      entity: "InstallationQuantity",
      entityId: created.id,
      entityLabel: current.productCode,
      summary: `Corrected installed quantity from ${current.quantity} to ${input.quantity}`,
      details: {
        previousId: current.id,
        previousQuantity: current.quantity,
        quantity: input.quantity,
        productCode: current.productCode,
        supplierId: current.supplierId,
        submissionKey,
      },
    });
    return { id: created.id };
  });
}

export async function reverseInstallationQuantity(
  input: { id: string; note?: string | null },
  actor: InstallationActor,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const current = await tx.installationQuantity.findUnique({ where: { id: input.id } });
    if (!current) throw new NotFoundError("Installation quantity not found.");
    authorize(actor, current.source as InstallationSource);
    await lockProject(tx, current.projectId);
    const replaced = await tx.installationQuantity.updateMany({
      where: { id: current.id, deletedAt: null },
      data: { deletedAt: new Date(), note: input.note ?? current.note },
    });
    if (replaced.count !== 1) throw new ConcurrencyError();
    await recordAudit(tx, {
      userId: actor.id,
      userLabel: actor.fullName,
      action: "INSTALLATION_QUANTITY_REVERSED",
      entity: "InstallationQuantity",
      entityId: current.id,
      entityLabel: current.productCode,
      summary: `Cancelled recording of installed quantity ${current.quantity}`,
      details: {
        previousQuantity: current.quantity,
        quantity: 0,
        productCode: current.productCode,
        supplierId: current.supplierId,
        reversed: true,
      },
    });
  });
}

export async function loadInstallationFormContext(
  projectId: string,
): Promise<InstallationFormContext> {
  const [planned, catalogue, contractors, activeRecords] = await Promise.all([
    prisma.projectProductLine.findMany({
      where: {
        deletedAt: null,
        technicalData: { projectId },
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { category: true, description: true, quantity: true },
    }),
    prisma.configOption.findMany({
      where: { category: "PRODUCT_TYPE", deletedAt: null, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
      select: { code: true, label: true },
    }),
    listInstallationContractors(projectId),
    prisma.installationQuantity.findMany({
      where: { projectId, deletedAt: null },
      select: { productCode: true, quantity: true },
    }),
  ]);
  const installedByCode = new Map<string, number>();
  for (const record of activeRecords) {
    installedByCode.set(
      record.productCode,
      (installedByCode.get(record.productCode) ?? 0) + record.quantity,
    );
  }
  const catalogueByCode = new Map(catalogue.map((option) => [option.code, option.label]));
  const products: InstallationProductChoice[] = [];
  const seen = new Set<string>();
  for (const line of planned) {
    const code = normalizeCode(line.category);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    products.push({
      code,
      label: catalogueByCode.get(code) || line.description || code,
      plannedQuantity: line.quantity,
      previouslyInstalled: installedByCode.has(code) ? (installedByCode.get(code) ?? 0) : null,
    });
  }
  return {
    products,
    extraProducts: catalogue.filter((option) => !seen.has(option.code)),
    contractors,
  };
}

export async function listInstallationContractors(
  projectId: string,
): Promise<InstallationContractorChoice[]> {
  const ids = await prisma.$transaction((tx) => contractorIds(tx, projectId));
  if (ids.size === 0) return [];
  const suppliers = await prisma.supplier.findMany({
    where: { id: { in: [...ids] }, deletedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return suppliers;
}

export async function listInstallationQuantities(projectId: string) {
  return prisma.installationQuantity.findMany({
    where: { projectId },
    orderBy: [{ createdAt: "desc" }],
    include: {
      supplier: { select: { name: true } },
      recordedBy: { select: { fullName: true } },
    },
  });
}

export function parseInstalledQuantityForm(formData: FormData): {
  submissionKey: string;
  occurredAt: Date | null;
  confirmedPerformed: boolean;
  lines: InstallationLineInput[];
  positivePosted: boolean;
} {
  const codes = formData.getAll("installedProductCode").map((value) => String(value).trim());
  const quantities = formData.getAll("installedQuantity").map((value) => String(value).trim());
  const suppliers = formData.getAll("installedSupplierId").map((value) => String(value).trim());
  const extraCode = String(formData.get("installedExtraProductCode") ?? "").trim();
  const extraQuantity = String(formData.get("installedExtraQuantity") ?? "").trim();
  const extraSupplier = String(formData.get("installedExtraSupplierId") ?? "").trim();
  if (extraCode || extraQuantity) {
    codes.push(extraCode);
    quantities.push(extraQuantity);
    suppliers.push(extraSupplier);
  }

  const lines: InstallationLineInput[] = [];
  let positivePosted = false;
  for (let index = 0; index < Math.max(codes.length, quantities.length); index += 1) {
    const raw = quantities[index] ?? "";
    if (raw === "") continue;
    if (!/^\d+$/.test(raw)) {
      throw new AppError("Installed quantity must be a whole number from 0 to 10000.");
    }
    const quantity = Number(raw);
    if (quantity > 0) positivePosted = true;
    const productCode = codes[index] ?? "";
    if (!productCode) {
      throw new AppError("Choose the product for each installed quantity.");
    }
    lines.push({
      productCode,
      quantity,
      supplierId: suppliers[index] || null,
    });
  }

  const confirmed = String(formData.get("installedConfirmed") ?? "");
  return {
    submissionKey: String(formData.get("submissionKey") ?? "").trim(),
    occurredAt: parseDateInput(formData.get("installedOccurredAt")),
    confirmedPerformed: confirmed === "1" || confirmed === "true" || confirmed === "on",
    lines,
    positivePosted,
  };
}
