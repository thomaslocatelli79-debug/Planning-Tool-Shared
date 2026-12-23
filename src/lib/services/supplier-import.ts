/**
 * Import Excel fornitori (Admin) — preview + apply transazionale.
 */
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { teamColorFromCode } from "@/lib/domain/team-color";
import { AppError } from "@/lib/errors";
import { encodeList } from "@/lib/utils/list";

export type SupplierImportRow = {
  rowNumber: number;
  supplierCode: string;
  supplierName: string;
  baseCity: string;
  products: string;
  teamCode: string;
  teamName: string;
  technicians: number;
  active: boolean;
};

export type SupplierImportPreview = {
  rows: SupplierImportRow[];
  suppliersToCreate: string[];
  suppliersToUpdate: string[];
  teamsToCreate: string[];
  errors: string[];
};

function cellText(value: ExcelJS.CellValue): string {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number") return String(value).trim();
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "object" && "text" in value && typeof value.text === "string") {
    return value.text.trim();
  }
  return String(value).trim();
}

function parseActive(raw: string): boolean {
  const v = raw.toUpperCase();
  return v === "" || v === "TRUE" || v === "1" || v === "SI" || v === "SÌ" || v === "YES";
}

export async function parseSupplierWorkbook(
  buffer: Buffer,
): Promise<SupplierImportPreview> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new AppError("The Excel file contains no sheets.");

  const rows: SupplierImportRow[] = [];
  const errors: string[] = [];

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const supplierCode = cellText(row.getCell(1).value);
    const supplierName = cellText(row.getCell(2).value);
    const baseCity = cellText(row.getCell(3).value);
    const products = cellText(row.getCell(4).value);
    const teamCode = cellText(row.getCell(5).value);
    const teamName = cellText(row.getCell(6).value);
    const techniciansRaw = cellText(row.getCell(7).value);
    const activeRaw = cellText(row.getCell(8).value);

    if (!supplierCode && !supplierName) return;

    if (!supplierCode) {
      errors.push(`Row ${rowNumber}: SupplierCode is required.`);
      return;
    }
    if (!supplierName) {
      errors.push(`Row ${rowNumber}: SupplierName is required.`);
      return;
    }
    if (!teamCode) {
      errors.push(`Row ${rowNumber}: TeamCode is required.`);
      return;
    }
    const technicians = Number(techniciansRaw || "2");
    if (!Number.isFinite(technicians) || technicians < 1 || technicians > 20) {
      errors.push(`Row ${rowNumber}: Technicians must be between 1 and 20.`);
      return;
    }

    rows.push({
      rowNumber,
      supplierCode: supplierCode.toUpperCase(),
      supplierName,
      baseCity: baseCity || "Da definire",
      products,
      teamCode: teamCode.toUpperCase(),
      teamName: teamName || teamCode,
      technicians,
      active: parseActive(activeRaw),
    });
  });

  const codes = [...new Set(rows.map((r) => r.supplierCode))];
  const existing = await prisma.supplier.findMany({
    where: { code: { in: codes }, deletedAt: null },
    select: { code: true },
  });
  const existingSet = new Set(existing.map((s) => s.code));
  const teamCodes = [...new Set(rows.map((r) => r.teamCode))];
  const existingTeams = await prisma.team.findMany({
    where: { code: { in: teamCodes }, deletedAt: null },
    select: { code: true, supplier: { select: { code: true } } },
  });
  const existingTeamSet = new Set(existingTeams.map((t) => t.code));
  const teamOwner = new Map(
    existingTeams.map((t) => [t.code, t.supplier.code] as const),
  );

  // TeamCode e' globalmente univoco: non puo' appartenere a due fornitori.
  const teamToSupplierInFile = new Map<string, string>();
  for (const row of rows) {
    const prev = teamToSupplierInFile.get(row.teamCode);
    if (prev && prev !== row.supplierCode) {
      errors.push(
        `TeamCode ${row.teamCode} is used by ${prev} and ${row.supplierCode}: crew codes must be unique across all suppliers (e.g. SUB001-T01).`,
      );
    } else {
      teamToSupplierInFile.set(row.teamCode, row.supplierCode);
    }
    const owner = teamOwner.get(row.teamCode);
    if (owner && owner !== row.supplierCode) {
      errors.push(
        `Row ${row.rowNumber}: TeamCode ${row.teamCode} already exists for supplier ${owner}.`,
      );
    }
  }

  return {
    rows,
    suppliersToCreate: codes.filter((c) => !existingSet.has(c)),
    suppliersToUpdate: codes.filter((c) => existingSet.has(c)),
    teamsToCreate: teamCodes.filter((c) => !existingTeamSet.has(c)),
    errors,
  };
}

export async function applySupplierImport(
  rows: SupplierImportRow[],
  userId: string,
): Promise<{ suppliers: number; teams: number }> {
  if (rows.length === 0) throw new AppError("There are no rows to import.");

  // Rivalida prima dell'apply (non fidarsi solo del JSON client).
  const previewLikeErrors: string[] = [];
  const teamToSupplierInFile = new Map<string, string>();
  for (const row of rows) {
    if (!row.supplierCode || !row.teamCode) {
      previewLikeErrors.push("Incomplete row: SupplierCode and TeamCode are required.");
      continue;
    }
    const prev = teamToSupplierInFile.get(row.teamCode);
    if (prev && prev !== row.supplierCode) {
      previewLikeErrors.push(
        `TeamCode ${row.teamCode} conflicts between ${prev} and ${row.supplierCode}.`,
      );
    } else {
      teamToSupplierInFile.set(row.teamCode, row.supplierCode);
    }
  }
  const existingTeams = await prisma.team.findMany({
    where: {
      code: { in: [...teamToSupplierInFile.keys()] },
      deletedAt: null,
    },
    select: { code: true, supplier: { select: { code: true } } },
  });
  for (const team of existingTeams) {
    const wanted = teamToSupplierInFile.get(team.code);
    if (wanted && team.supplier.code !== wanted) {
      previewLikeErrors.push(
        `TeamCode ${team.code} appartiene gia' a ${team.supplier.code}.`,
      );
    }
  }
  if (previewLikeErrors.length > 0) {
    throw new AppError(previewLikeErrors.slice(0, 5).join(" "));
  }

  let suppliers = 0;
  let teams = 0;

  await prisma.$transaction(async (tx) => {
    const bySupplier = new Map<string, SupplierImportRow[]>();
    for (const row of rows) {
      const list = bySupplier.get(row.supplierCode) ?? [];
      list.push(row);
      bySupplier.set(row.supplierCode, list);
    }

    for (const [code, supplierRows] of bySupplier) {
      const first = supplierRows[0]!;
      const products = encodeList(
        first.products
          .split(";")
          .map((p) => p.trim())
          .filter(Boolean),
      );
      const teamCount = new Set(supplierRows.map((r) => r.teamCode)).size;
      const avgTech = Math.round(
        supplierRows.reduce((s, r) => s + r.technicians, 0) / supplierRows.length,
      );

      await tx.supplier.upsert({
        where: { code },
        create: {
          code,
          name: first.supplierName,
          city: first.baseCity,
          defaultBaseLocation: first.baseCity,
          defaultTeamCount: Math.max(1, teamCount),
          defaultTechniciansPerTeam: avgTech || 2,
          notes: products ? `Prodotti: ${products}` : null,
          isActive: first.active,
          status: first.active ? "ATTIVO" : "DISATTIVO",
        },
        update: {
          name: first.supplierName,
          city: first.baseCity,
          defaultBaseLocation: first.baseCity,
          defaultTeamCount: Math.max(1, teamCount),
          defaultTechniciansPerTeam: avgTech || 2,
          isActive: first.active,
          status: first.active ? "ATTIVO" : "DISATTIVO",
        },
      });
      suppliers += 1;

      const supplier = await tx.supplier.findUniqueOrThrow({ where: { code } });

      for (const row of supplierRows) {
        const existingTeam = await tx.team.findUnique({
          where: { code: row.teamCode },
        });
        if (existingTeam && existingTeam.supplierId !== supplier.id) {
          throw new AppError(
            `TeamCode ${row.teamCode} belongs to another supplier: import cancelled.`,
          );
        }
        await tx.team.upsert({
          where: { code: row.teamCode },
          create: {
            code: row.teamCode,
            name: row.teamName,
            supplierId: supplier.id,
            defaultTechnicians: row.technicians,
            leadName: "Da assegnare",
            baseCity: row.baseCity,
            province: "ND",
            region: "ND",
            macroArea: "NORD",
            productTypes: products,
            color: teamColorFromCode(row.teamCode),
            isActive: row.active,
            status: row.active ? "ATTIVA" : "DISATTIVA",
            createdById: userId,
          },
          update: {
            name: row.teamName,
            // supplierId immutabile su update: evita riassegnazione cross-fornitore
            defaultTechnicians: row.technicians,
            baseCity: row.baseCity,
            productTypes: products,
            isActive: row.active,
            status: row.active ? "ATTIVA" : "DISATTIVA",
          },
        });
        teams += 1;
      }
    }
  });

  return { suppliers, teams };
}

export async function buildSupplierTemplateBuffer(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Fornitori");
  sheet.columns = [
    { header: "SupplierCode", width: 14 },
    { header: "SupplierName", width: 36 },
    { header: "BaseCity", width: 18 },
    { header: "Products", width: 40 },
    { header: "TeamCode", width: 12 },
    { header: "TeamName", width: 20 },
    { header: "Technicians", width: 12 },
    { header: "Active", width: 10 },
  ];
  sheet.addRow([
    "SUB001",
    "ABC Installazioni",
    "L'Aquila",
    "Portoni;Rampe",
    "SUB001-T01",
    "Squadra 1",
    2,
    "TRUE",
  ]);
  sheet.addRow([
    "SUB001",
    "ABC Installazioni",
    "L'Aquila",
    "Portoni",
    "SUB001-T02",
    "Squadra 2",
    2,
    "TRUE",
  ]);
  sheet.addRow([
    "SUB002",
    "XYZ Service Artigiano",
    "Roma",
    "Porte",
    "SUB002-T01",
    "Squadra 1",
    1,
    "TRUE",
  ]);
  sheet.getRow(1).font = { bold: true };
  const buf = await workbook.xlsx.writeBuffer();
  return Buffer.from(buf);
}
