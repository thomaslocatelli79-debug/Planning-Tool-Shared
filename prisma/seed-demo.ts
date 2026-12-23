/**
 * Seed DEMO — npm run db:seed-demo. Not for production.
 *
 * Dati dimostrativi per E2E e ambienti di sviluppo:
 * ruoli, impostazioni, cataloghi, utenti, fornitore principale,
 * squadre, commesse (COM-2026-*), multi-fornitore, festivita'.
 */
import { PrismaClient } from "@prisma/client";
import { addDays, startOfDay, startOfWeek } from "date-fns";
import { hashPassword } from "../src/lib/auth/password";
import { DEFAULT_CONFIG_CATALOGS } from "../src/lib/domain/config-catalog";
import {
  buildMapsUrl,
  macroAreaOfProvince,
  regionOfProvince,
} from "../src/lib/domain/geo";
import {
  READINESS_TEMPLATE,
  computeReadiness,
} from "../src/lib/domain/readiness";
import { SETTING_DEFINITIONS } from "../src/lib/domain/settings";
import { teamColorFromCode } from "../src/lib/domain/team-color";
import { weekKey } from "../src/lib/utils/dates";
import { encodeList } from "../src/lib/utils/list";

const prisma = new PrismaClient();

const MONDAY = startOfWeek(startOfDay(new Date()), { weekStartsOn: 1 });
const day = (offset: number) => addDays(MONDAY, offset);

const ROLES = [
  {
    code: "ADMIN",
    label: "Amministratore",
    description: "Gestione completa: utenti, personalizzazione, backup, audit.",
    sortOrder: 1,
  },
  {
    code: "OPERATIONS_MANAGER",
    label: "Responsabile Operations",
    description: "Vede tutto, approva o forza pianificazioni, risolve conflitti.",
    sortOrder: 2,
  },
  {
    code: "PLANNER",
    label: "Planner",
    description: "Crea preplanning, readiness, comunicazione cliente, Green Light.",
    sortOrder: 3,
  },
  {
    code: "HS_USER",
    label: "Utente H&S",
    description: "Revisiona e conferma Accesso/H&S sulle commesse.",
    sortOrder: 4,
  },
  {
    code: "INSTALLATORE",
    label: "Installatore (legacy)",
    description: "Compatibilita' legacy — preferire INSTALLATORE_ADMIN/USER.",
    sortOrder: 5,
  },
  {
    code: "INSTALLATORE_ADMIN",
    label: "Installatore admin fornitore",
    description: "Planning e capacita' del proprio fornitore.",
    sortOrder: 6,
  },
  {
    code: "INSTALLATORE_USER",
    label: "Installatore operativo",
    description: "Accetta/propone, note, segnala problemi.",
    sortOrder: 7,
  },
  {
    code: "VIEWER",
    label: "Sola lettura",
    description: "Consultazione senza possibilita' di modifica.",
    sortOrder: 8,
  },
] as const;

type SeedUser = {
  email: string;
  username: string;
  fullName: string;
  role: string;
  password: string;
  supplierId?: string | null;
  key: string;
};

async function upsertRoles() {
  for (const role of ROLES) {
    await prisma.role.upsert({
      where: { code: role.code },
      create: role,
      update: {
        label: role.label,
        description: role.description,
        sortOrder: role.sortOrder,
      },
    });
  }
}

async function upsertSettings() {
  for (const setting of SETTING_DEFINITIONS) {
    await prisma.appSetting.upsert({
      where: { key: setting.key },
      create: {
        key: setting.key,
        value: setting.defaultValue,
        label: setting.label,
        description: setting.description,
        group: setting.group,
        valueType: setting.valueType,
      },
      update: {
        label: setting.label,
        description: setting.description,
        group: setting.group,
        valueType: setting.valueType,
      },
    });
  }
}

/** Upsert cataloghi come nel seed produzione (se il modello ConfigOption e' disponibile). */
async function upsertConfigCatalogs() {
  const client = prisma as PrismaClient & {
    configOption?: {
      upsert: (args: {
        where: { category_code: { category: string; code: string } };
        create: {
          category: string;
          code: string;
          label: string;
          sortOrder: number;
          isActive: boolean;
          requiresText: boolean;
        };
        update: {
          label: string;
          sortOrder: number;
          requiresText: boolean;
        };
      }) => Promise<unknown>;
    };
  };

  if (!client.configOption) {
    console.log(
      "ConfigOption non presente nel client Prisma — cataloghi DEFAULT_CONFIG_CATALOGS saltati.",
    );
    return 0;
  }

  let count = 0;
  for (const catalog of DEFAULT_CONFIG_CATALOGS) {
    for (const [index, item] of catalog.items.entries()) {
      await client.configOption.upsert({
        where: {
          category_code: { category: catalog.category, code: item.code },
        },
        create: {
          category: catalog.category,
          code: item.code,
          label: item.label,
          sortOrder: index + 1,
          isActive: true,
          requiresText: item.requiresText ?? false,
        },
        update: {
          label: item.label,
          sortOrder: index + 1,
          requiresText: item.requiresText ?? false,
        },
      });
      count += 1;
    }
  }
  return count;
}

async function upsertUser(def: SeedUser): Promise<string> {
  const passwordHash = await hashPassword(def.password);
  const row = await prisma.user.upsert({
    where: { email: def.email },
    create: {
      email: def.email,
      username: def.username,
      fullName: def.fullName,
      role: def.role,
      passwordHash,
      mustChangePassword: true,
      isActive: true,
      status: "ATTIVO",
      supplierId: def.supplierId ?? null,
      notes: "Account demo seed-demo",
    },
    update: {
      username: def.username,
      fullName: def.fullName,
      role: def.role,
      passwordHash,
      mustChangePassword: true,
      isActive: true,
      status: "ATTIVO",
      supplierId: def.supplierId ?? null,
      deletedAt: null,
    },
  });
  return row.id;
}

async function seedReadiness(projectId: string, mode: "GREEN" | "MIXED" | "YELLOW") {
  for (const item of READINESS_TEMPLATE) {
    let state = "GIALLO";
    if (mode === "GREEN") {
      state = "VERDE";
    } else if (mode === "MIXED") {
      // Alcune voci bloccanti aperte (per forzare Green Light in E2E).
      const openCodes = new Set([
        "AREA_LIBERA",
        "ENERGIA_ELETTRICA",
        "MATERIALE_VERIFICATO",
      ]);
      state = openCodes.has(item.code) ? "GIALLO" : "VERDE";
    }

    await prisma.readinessItem.upsert({
      where: { projectId_code: { projectId, code: item.code } },
      create: {
        projectId,
        code: item.code,
        label: item.label,
        sortOrder: item.sortOrder,
        state,
        responsibility: item.defaultResponsibility,
        isBlocking: item.isBlocking,
        restricted: item.restricted,
        status: state === "VERDE" ? "CHIUSA" : "APERTA",
        confirmedAt: state === "VERDE" ? new Date() : null,
      },
      update: {
        label: item.label,
        sortOrder: item.sortOrder,
        state,
        responsibility: item.defaultResponsibility,
        isBlocking: item.isBlocking,
        restricted: item.restricted,
        status: state === "VERDE" ? "CHIUSA" : "APERTA",
        confirmedAt: state === "VERDE" ? new Date() : null,
        deletedAt: null,
      },
    });
  }

  const items = await prisma.readinessItem.findMany({
    where: { projectId, deletedAt: null },
  });
  const summary = computeReadiness(
    items.map((item) => ({
      code: item.code,
      label: item.label,
      state: item.state as "VERDE" | "GIALLO" | "ROSSO" | "GRIGIO",
      isBlocking: item.isBlocking,
      responsibility: item.responsibility as "AZIENDA" | "INSTALLATORE" | "CLIENTE",
    })),
  );

  await prisma.project.update({
    where: { id: projectId },
    data: {
      readinessStatus: summary.overall,
      readinessPercent: summary.percent,
      blockingCount: summary.blockingOpenCount,
      customerContacted: summary.customerContacted,
      customerContactedAt: summary.customerContacted ? new Date() : null,
      agreedDate: summary.dateAgreed ? day(5) : null,
    },
  });
}

async function ensureAssignment(input: {
  projectId: string;
  teamId: string;
  start: Date;
  end: Date;
  technicians: number;
  createdById: string | null;
  note: string;
  confirmed?: boolean;
}) {
  const existing = await prisma.planningAssignment.findFirst({
    where: {
      projectId: input.projectId,
      status: "ATTIVA",
      deletedAt: null,
    },
    orderBy: { createdAt: "asc" },
  });
  if (existing) {
    await prisma.planningAssignment.update({
      where: { id: existing.id },
      data: {
        teamId: input.teamId,
        startDate: input.start,
        endDate: input.end,
        technicians: input.technicians,
        durationDays: inclusiveDaysLocal(input.start, input.end),
        confirmedByCompany: input.confirmed ?? true,
        confirmedBySupplier: input.confirmed ?? true,
        note: input.note,
        supersededAt: null,
      },
    });
    return existing.id;
  }

  const row = await prisma.planningAssignment.create({
    data: {
      projectId: input.projectId,
      teamId: input.teamId,
      startDate: input.start,
      endDate: input.end,
      technicians: input.technicians,
      durationDays: inclusiveDaysLocal(input.start, input.end),
      status: "ATTIVA",
      confirmedByCompany: input.confirmed ?? true,
      confirmedBySupplier: input.confirmed ?? true,
      note: input.note,
      createdById: input.createdById,
    },
  });
  return row.id;
}

function inclusiveDaysLocal(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

async function ensureTechnicalData(
  projectId: string,
  data: {
    mainProductType: string;
    technicians: number;
    durationDays: number;
    createdById: string;
    installationType?: string;
  },
) {
  const existing = await prisma.projectTechnicalData.findUnique({
    where: { projectId },
  });
  if (existing) return;
  await prisma.projectTechnicalData.create({
    data: {
      projectId,
      mainProductType: data.mainProductType,
      suggestedTechnicians: data.technicians,
      suggestedDurationDays: data.durationDays,
      agreedDurationDays: data.durationDays,
      installationType: data.installationType,
      status: "COMPILATA",
      createdById: data.createdById,
    },
  });
}

async function seedMainProjects(ctx: {
  plannerId: string;
  operationsId: string;
  supplierId: string;
  teams: Map<string, string>;
}) {
  const sq1 = ctx.teams.get("SQ1")!;
  const sq2 = ctx.teams.get("SQ2")!;
  let created = 0;

  // --- COM-2026-001: Green Light pronta, assegnata a SQ1 day(5)-day(7) -----
  {
    const code = "COM-2026-001";
    let project = await prisma.project.findUnique({ where: { code } });
    if (!project) {
      project = await prisma.project.create({
        data: {
          code,
          title: "Porte rapide Magazzino Nord",
          customerName: "Logistica Brianza S.p.A.",
          siteAddress: "Via Industriale 12",
          zipCode: "20092",
          city: "Cinisello Balsamo",
          province: "MI",
          region: "Lombardia",
          macroArea: "NORD",
          contactName: "Elena Riva",
          contactPhone: "+39 02 9000111",
          contactEmail: "e.riva@logisticabrianza.test",
          plannerId: ctx.plannerId,
          supplierId: ctx.supplierId,
          assignedTeamId: sq1,
          priority: "ALTA",
          status: "GREEN_LIGHT",
          planningStatus: "CONFERMATA",
          matrixCategory: "GREEN_LIGHT",
          plannedStart: day(5),
          plannedEnd: day(7),
          technicians: 3,
          durationDays: 3,
          earliestDate: day(1),
          latestDate: day(21),
          customerTargetDate: day(7),
          greenLight: true,
          greenLightAt: new Date(),
          greenLightById: ctx.operationsId,
          confirmedAt: new Date(),
          customerContacted: true,
          customerContactedAt: new Date(),
          customerContactedById: ctx.plannerId,
          agreedDate: day(5),
          customerNotContactedFlag: false,
          installerNotConfirmedFlag: false,
          createdById: ctx.plannerId,
          mapsUrl: buildMapsUrl({
            siteAddress: "Via Industriale 12",
            zipCode: "20092",
            city: "Cinisello Balsamo",
            province: "MI",
          }),
          description: "Commessa demo Green Light per E2E (COM-2026-001).",
          electricalPreparationsJson: [
            "LINEA_ALIMENTAZIONE_QUADRO",
            "DA_VERIFICARE",
          ],
          civilPreparationsJson: ["FOSSA_RAMPA"],
          otherWorksNote: "Opere extra fittizie",
          liftingResponsibility: "AZIENDA",
          liftingEquipmentTypesJson: ["PLE"],
          unloadingStatus: "INSTALLATORE",
          unloadingResponsibility: "INSTALLATORE",
          deliveryStatus: "RITIRO_CLIENTE",
        },
      });
      created += 1;
    } else {
      // Soft: non ricrea, ma riallinea lo stato E2E critico.
      project = await prisma.project.update({
        where: { id: project.id },
        data: {
          supplierId: ctx.supplierId,
          assignedTeamId: sq1,
          plannerId: ctx.plannerId,
          status: "GREEN_LIGHT",
          planningStatus: "CONFERMATA",
          matrixCategory: "GREEN_LIGHT",
          plannedStart: day(5),
          plannedEnd: day(7),
          technicians: 3,
          durationDays: 3,
          greenLight: true,
          greenLightAt: project.greenLightAt ?? new Date(),
          greenLightById: project.greenLightById ?? ctx.operationsId,
          deletedAt: null,
          electricalPreparationsJson: [
            "LINEA_ALIMENTAZIONE_QUADRO",
            "DA_VERIFICARE",
          ],
          civilPreparationsJson: ["FOSSA_RAMPA"],
          otherWorksNote: "Opere extra fittizie",
          liftingResponsibility: "AZIENDA",
          liftingEquipmentTypesJson: ["PLE"],
          unloadingStatus: "INSTALLATORE",
          unloadingResponsibility: "INSTALLATORE",
          deliveryStatus: "RITIRO_CLIENTE",
        },
      });
    }
    await ensureTechnicalData(project.id, {
      mainProductType: "Porte rapide",
      technicians: 3,
      durationDays: 3,
      createdById: ctx.plannerId,
      installationType: "Nuova installazione",
    });
    await seedReadiness(project.id, "GREEN");
    await ensureAssignment({
      projectId: project.id,
      teamId: sq1,
      start: day(5),
      end: day(7),
      technicians: 3,
      createdById: ctx.plannerId,
      note: "Seed demo assegnazione COM-2026-001",
      confirmed: true,
    });
  }

  // --- COM-2026-002: confermata con conflitto SQ1 (sovrapposizione su 001) -
  {
    const code = "COM-2026-002";
    let project = await prisma.project.findUnique({ where: { code } });
    if (!project) {
      project = await prisma.project.create({
        data: {
          code,
          title: "Portoni sezionali Stabilimento Ovest",
          customerName: "MetalTech S.r.l.",
          siteAddress: "Via dei Lavori 8",
          zipCode: "20090",
          city: "Segrate",
          province: "MI",
          region: "Lombardia",
          macroArea: "NORD",
          contactName: "Marco Neri",
          contactPhone: "+39 02 8000222",
          plannerId: ctx.plannerId,
          supplierId: ctx.supplierId,
          assignedTeamId: sq1,
          priority: "NORMALE",
          status: "CONFERMATA",
          planningStatus: "CONFERMATA",
          matrixCategory: "CONFERMATO",
          plannedStart: day(5),
          plannedEnd: day(7),
          technicians: 2,
          durationDays: 3,
          earliestDate: day(1),
          latestDate: day(28),
          customerTargetDate: day(10),
          greenLight: false,
          confirmedAt: new Date(),
          customerNotContactedFlag: false,
          installerNotConfirmedFlag: false,
          createdById: ctx.plannerId,
          mapsUrl: buildMapsUrl({
            siteAddress: "Via dei Lavori 8",
            zipCode: "20090",
            city: "Segrate",
            province: "MI",
          }),
          description:
            "Commessa demo con doppia assegnazione SQ1 (conflitto E2E).",
        },
      });
      created += 1;
    } else {
      project = await prisma.project.update({
        where: { id: project.id },
        data: {
          supplierId: ctx.supplierId,
          assignedTeamId: sq1,
          plannerId: ctx.plannerId,
          status: "CONFERMATA",
          planningStatus: "CONFERMATA",
          matrixCategory: "CONFERMATO",
          plannedStart: day(5),
          plannedEnd: day(7),
          technicians: 2,
          durationDays: 3,
          greenLight: false,
          deletedAt: null,
        },
      });
    }
    await ensureTechnicalData(project.id, {
      mainProductType: "Portoni sezionali",
      technicians: 2,
      durationDays: 3,
      createdById: ctx.plannerId,
    });
    await seedReadiness(project.id, "MIXED");
    await ensureAssignment({
      projectId: project.id,
      teamId: sq1,
      start: day(5),
      end: day(7),
      technicians: 2,
      createdById: ctx.plannerId,
      note: "Seed demo assegnazione COM-2026-002 (conflitto)",
      confirmed: true,
    });
  }

  // --- COM-2026-004: IN_PROPOSTA per controproposta Installatore ------------
  {
    const code = "COM-2026-004";
    let project = await prisma.project.findUnique({ where: { code } });
    if (!project) {
      project = await prisma.project.create({
        data: {
          code,
          title: "Porte tagliafuoco Centro logistico",
          customerName: "DistriFood Italia S.p.A.",
          siteAddress: "Strada Provinciale 14",
          zipCode: "20861",
          city: "Brugherio",
          province: "MB",
          region: "Lombardia",
          macroArea: "NORD",
          contactName: "Sara Conti",
          contactPhone: "+39 039 7000333",
          plannerId: ctx.plannerId,
          supplierId: ctx.supplierId,
          assignedTeamId: sq2,
          priority: "NORMALE",
          status: "PROPOSTA",
          planningStatus: "IN_PROPOSTA",
          matrixCategory: "PROPOSTA",
          plannedStart: day(12),
          plannedEnd: day(14),
          technicians: 2,
          durationDays: 3,
          earliestDate: day(5),
          latestDate: day(40),
          customerTargetDate: day(20),
          firstProposalAt: new Date(),
          customerNotContactedFlag: false,
          installerNotConfirmedFlag: true,
          createdById: ctx.plannerId,
          mapsUrl: buildMapsUrl({
            siteAddress: "Strada Provinciale 14",
            zipCode: "20861",
            city: "Brugherio",
            province: "MB",
          }),
          description: "Commessa demo in proposta per workflow E2E.",
        },
      });
      created += 1;
    } else {
      project = await prisma.project.update({
        where: { id: project.id },
        data: {
          supplierId: ctx.supplierId,
          assignedTeamId: sq2,
          plannerId: ctx.plannerId,
          status: "PROPOSTA",
          planningStatus: "IN_PROPOSTA",
          matrixCategory: "PROPOSTA",
          plannedStart: day(12),
          plannedEnd: day(14),
          technicians: 2,
          durationDays: 3,
          deletedAt: null,
        },
      });
    }
    await ensureTechnicalData(project.id, {
      mainProductType: "Porte tagliafuoco",
      technicians: 2,
      durationDays: 3,
      createdById: ctx.plannerId,
    });
    await seedReadiness(project.id, "GREEN");
    const proposalExists = await prisma.planningProposal.findFirst({
      where: {
        projectId: project.id,
        kind: "PROPOSTA",
        status: "IN_ATTESA",
        deletedAt: null,
      },
    });
    if (!proposalExists) {
      await prisma.planningProposal.create({
        data: {
          projectId: project.id,
          revisionNumber: 1,
          kind: "PROPOSTA",
          status: "IN_ATTESA",
          teamId: sq2,
          startDate: day(12),
          endDate: day(14),
          technicians: 2,
          durationDays: 3,
          note: "Proposta seed demo COM-2026-004",
          createdById: ctx.plannerId,
        },
      });
    }
  }

  return created;
}

async function seedTeamAvailabilities(
  teams: Map<string, string>,
  createdById: string | null,
) {
  for (const [code, teamId] of teams) {
    const start = day(0);
    const end = day(20);
    const note = `Seed demo disponibilita' ${code}`;
    const existing = await prisma.teamAvailability.findFirst({
      where: { teamId, notes: note, deletedAt: null },
    });
    if (existing) continue;
    await prisma.teamAvailability.create({
      data: {
        teamId,
        startDate: start,
        endDate: end,
        status: "DISPONIBILE",
        technicians: code === "SQ1" || code === "SQ4" ? 3 : 2,
        weekKey: weekKey(start),
        notes: note,
        createdById,
      },
    });
  }
}

/** Fornitori aggiuntivi, utenti isolati, preplanning ALFA, snag su COM-2026-001. */
async function seedMultiSupplier(users: Map<string, string>): Promise<void> {
  const holidays = [
    { date: day(4), name: "Festivita' demo" },
    { date: day(11), name: "Chiusura aziendale demo" },
  ];
  for (const h of holidays) {
    await prisma.holiday.upsert({
      where: { date_name: { date: h.date, name: h.name } },
      update: { status: "ATTIVA" },
      create: { date: h.date, name: h.name, status: "ATTIVA" },
    });
  }

  const suppliers = [
    {
      code: "DEMO-ALFA",
      name: "Alfa Montaggi Nord S.r.l. (demo)",
      city: "Torino",
      province: "TO",
      region: "Piemonte",
      email: "alfa@local.test",
    },
    {
      code: "DEMO-BETA",
      name: "Beta Service Sud S.p.A. (demo)",
      city: "Bari",
      province: "BA",
      region: "Puglia",
      email: "beta@local.test",
    },
  ];

  const supplierIds: string[] = [];
  for (const s of suppliers) {
    const row = await prisma.supplier.upsert({
      where: { code: s.code },
      update: {
        name: s.name,
        isMainInstaller: false,
        city: s.city,
        province: s.province,
        region: s.region,
        email: s.email,
        deletedAt: null,
        isActive: true,
      },
      create: {
        code: s.code,
        name: s.name,
        isMainInstaller: false,
        contactName: s.name.split(" ")[0],
        phone: "+39 011 0000000",
        email: s.email,
        city: s.city,
        province: s.province,
        region: s.region,
        notes: "Fornitore demo multi-tenant (seed-demo).",
        defaultTeamCount: 1,
        defaultTechniciansPerTeam: 2,
      },
    });
    supplierIds.push(row.id);
  }

  await upsertUser({
    key: "alfa",
    email: "alfa@local.test",
    username: "alfa",
    fullName: "Paolo Alfa",
    role: "INSTALLATORE_ADMIN",
    password: "Alfa123!",
    supplierId: supplierIds[0],
  });
  await upsertUser({
    key: "beta",
    email: "beta@local.test",
    username: "beta",
    fullName: "Maria Beta",
    role: "INSTALLATORE_ADMIN",
    password: "Beta123!",
    supplierId: supplierIds[1],
  });

  const teamDefs = [
    {
      code: "ALFA-1",
      name: "Alfa Squadra 1",
      supplierId: supplierIds[0]!,
      city: "Torino",
      province: "TO",
    },
    {
      code: "BETA-1",
      name: "Beta Squadra 1",
      supplierId: supplierIds[1]!,
      city: "Bari",
      province: "BA",
    },
  ];

  const teamIds = new Map<string, string>();
  for (const t of teamDefs) {
    const region = regionOfProvince(t.province) ?? "Lombardia";
    const macroArea = macroAreaOfProvince(t.province) ?? "NORD";
    const row = await prisma.team.upsert({
      where: { code: t.code },
      update: {
        supplierId: t.supplierId,
        baseCity: t.city,
        province: t.province,
        region,
        macroArea,
        color: teamColorFromCode(t.code),
        deletedAt: null,
        isActive: true,
      },
      create: {
        code: t.code,
        name: t.name,
        supplierId: t.supplierId,
        defaultTechnicians: 2,
        leadName: `Capo ${t.code}`,
        phone: "+39 000 0000000",
        baseCity: t.city,
        province: t.province,
        region,
        macroArea,
        skills: encodeList(["Montaggio porte industriali"]),
        productTypes: encodeList(["Porte rapide"]),
        color: teamColorFromCode(t.code),
        notes: "Squadra demo multi-fornitore",
      },
    });
    teamIds.set(t.code, row.id);
  }

  // Preplanning dedicato su ALFA
  const alfaProjectCode = "DEMO-ALFA-PRE-01";
  const alfaExisting = await prisma.project.findUnique({
    where: { code: alfaProjectCode },
  });
  if (!alfaExisting) {
    const alfaTeam = teamIds.get("ALFA-1")!;
    const created = await prisma.project.create({
      data: {
        code: alfaProjectCode,
        title: "Preplanning Alfa — Magazzino Demo",
        customerName: "Cliente Alfa Demo S.p.A.",
        siteAddress: "Via Demo 1",
        city: "Torino",
        province: "TO",
        region: "Piemonte",
        macroArea: "NORD",
        plannerId: users.get("planner") ?? null,
        supplierId: supplierIds[0],
        assignedTeamId: alfaTeam,
        priority: "NORMALE",
        status: "DA_COMPLETARE",
        planningStatus: "PREPIANIFICATA",
        isPreplanning: true,
        matrixCategory: "PREPLANNING",
        plannedStart: day(7),
        plannedEnd: day(9),
        durationDays: 3,
        technicians: 2,
        createdById: users.get("planner") ?? null,
        mapsUrl: buildMapsUrl({
          siteAddress: "Via Demo 1",
          city: "Torino",
          province: "TO",
        }),
      },
    });
    await seedReadiness(created.id, "YELLOW");
    await prisma.preplanning.create({
      data: {
        projectId: created.id,
        supplierId: supplierIds[0]!,
        teamId: alfaTeam,
        startDate: day(7),
        endDate: day(9),
        durationDays: 3,
        technicians: 2,
        status: "PREPLANNED",
        note: "Capacita' riservata Alfa (seed-demo)",
        createdById: users.get("planner") ?? null,
      },
    });
  }

  // Return visit SNAG su COM-2026-001 se presente
  const com001 = await prisma.project.findUnique({
    where: { code: "COM-2026-001" },
  });
  if (com001) {
    const snagReason = "Seed demo ritorno snag COM-2026-001";
    const retExists = await prisma.returnVisit.findFirst({
      where: { projectId: com001.id, reason: snagReason, deletedAt: null },
    });
    if (!retExists) {
      await prisma.returnVisit.create({
        data: {
          projectId: com001.id,
          supplierId: com001.supplierId,
          teamId: com001.assignedTeamId,
          type: "SNAG",
          reason: snagReason,
          description: "Ritocco residuo dimostrativo su finiture.",
          priority: "ALTA",
          durationDays: 1,
          technicians: 1,
          plannedStart: day(3),
          plannedEnd: day(3),
          status: "PIANIFICATO",
          createdById: users.get("planner") ?? null,
        },
      });
    }
  }
}

async function main() {
  console.log("Seed DEMO Planning Tool: avvio...");
  console.log(`Settimana di riferimento (lunedi'): ${MONDAY.toISOString()}`);

  await upsertRoles();
  await upsertSettings();
  const catalogCount = await upsertConfigCatalogs();

  const mainSupplier = await prisma.supplier.upsert({
    where: { code: "INST-01" },
    update: {
      name: "Installazioni Tecniche Riunite S.r.l. (demo)",
      isMainInstaller: true,
      defaultTeamCount: 1,
      defaultTechniciansPerTeam: 2,
      city: "Milano",
      province: "MI",
      region: "Lombardia",
      isActive: true,
      deletedAt: null,
    },
    create: {
      code: "INST-01",
      name: "Installazioni Tecniche Riunite S.r.l. (demo)",
      isMainInstaller: true,
      contactName: "Giorgio Ferraro",
      phone: "+39 02 1234567",
      email: "installatore@local.test",
      city: "Milano",
      province: "MI",
      region: "Lombardia",
      notes: "Fornitore installatore principale (demo).",
      defaultTeamCount: 1,
      defaultTechniciansPerTeam: 2,
      defaultBaseLocation: "Milano",
    },
  });

  const userDefs: SeedUser[] = [
    {
      key: "admin",
      email: "admin@local.test",
      username: "admin",
      fullName: "Amministratore",
      role: "ADMIN",
      password: "Admin123!",
    },
    {
      key: "operations",
      email: "operations@local.test",
      username: "operations",
      fullName: "Operations Manager",
      role: "OPERATIONS_MANAGER",
      password: "Operations123!",
    },
    {
      key: "planner",
      email: "planner@local.test",
      username: "planner",
      fullName: "Luca Bertani",
      role: "PLANNER",
      password: "Planner123!",
    },
    {
      key: "marta",
      email: "marta@local.test",
      username: "marta",
      fullName: "Marta Fabbri",
      role: "PLANNER",
      password: "Planner123!",
    },
    {
      key: "installatore",
      email: "installatore@local.test",
      username: "installatore",
      fullName: "Giorgio Ferraro",
      role: "INSTALLATORE",
      password: "Installer123!",
      supplierId: mainSupplier.id,
    },
    {
      key: "hs",
      email: "hs@local.test",
      username: "hs",
      fullName: "Utente H&S",
      role: "HS_USER",
      password: "Hs123!",
    },
    {
      key: "viewer",
      email: "viewer@local.test",
      username: "viewer",
      fullName: "Utente Viewer",
      role: "VIEWER",
      password: "Viewer123!",
    },
  ];

  const users = new Map<string, string>();
  for (const def of userDefs) {
    const id = await upsertUser({
      ...def,
      supplierId: def.supplierId ?? null,
    });
    users.set(def.key, id);
  }

  const teamDefs = [
    {
      code: "SQ1",
      name: "Squadra Nord 1",
      leadName: "Andrea Rossi",
      baseCity: "Milano",
      province: "MI",
      techs: 3,
    },
    {
      code: "SQ2",
      name: "Squadra Nord 2",
      leadName: "Paolo Bianchi",
      baseCity: "Bergamo",
      province: "BG",
      techs: 2,
    },
    {
      code: "SQ3",
      name: "Squadra Nord 3",
      leadName: "Chiara Verdi",
      baseCity: "Brescia",
      province: "BS",
      techs: 2,
    },
    {
      code: "SQ4",
      name: "Squadra Ovest",
      leadName: "Davide Conti",
      baseCity: "Torino",
      province: "TO",
      techs: 3,
    },
    {
      code: "SQ5",
      name: "Squadra Est",
      leadName: "Elena Martini",
      baseCity: "Padova",
      province: "PD",
      techs: 2,
    },
  ];

  const teams = new Map<string, string>();
  for (const t of teamDefs) {
    const region = regionOfProvince(t.province) ?? "Lombardia";
    const macroArea = macroAreaOfProvince(t.province) ?? "NORD";
    const row = await prisma.team.upsert({
      where: { code: t.code },
      update: {
        name: t.name,
        supplierId: mainSupplier.id,
        defaultTechnicians: t.techs,
        leadName: t.leadName,
        baseCity: t.baseCity,
        province: t.province,
        region,
        macroArea,
        color: teamColorFromCode(t.code),
        deletedAt: null,
        isActive: true,
      },
      create: {
        code: t.code,
        name: t.name,
        supplierId: mainSupplier.id,
        defaultTechnicians: t.techs,
        leadName: t.leadName,
        phone: "+39 02 1000000",
        baseCity: t.baseCity,
        province: t.province,
        region,
        macroArea,
        skills: encodeList([
          "Montaggio porte industriali",
          "Porte rapide",
          "Automazioni",
        ]),
        productTypes: encodeList(["Porte rapide", "Portoni sezionali"]),
        color: teamColorFromCode(t.code),
        notes: "Squadra demo fornitore principale",
        createdById: users.get("admin") ?? null,
      },
    });
    teams.set(t.code, row.id);
  }

  await seedTeamAvailabilities(teams, users.get("installatore") ?? null);

  const projectsCreated = await seedMainProjects({
    plannerId: users.get("planner")!,
    operationsId: users.get("operations")!,
    supplierId: mainSupplier.id,
    teams,
  });

  await seedMultiSupplier(users);

  const counts = {
    roles: await prisma.role.count(),
    settings: await prisma.appSetting.count(),
    configCatalogItems: catalogCount,
    users: await prisma.user.count({ where: { deletedAt: null } }),
    suppliers: await prisma.supplier.count({ where: { deletedAt: null } }),
    teams: await prisma.team.count({ where: { deletedAt: null } }),
    projects: await prisma.project.count({ where: { deletedAt: null } }),
    readinessItems: await prisma.readinessItem.count({
      where: { deletedAt: null },
    }),
    assignments: await prisma.planningAssignment.count({
      where: { deletedAt: null },
    }),
    preplannings: await prisma.preplanning.count({
      where: { deletedAt: null },
    }),
    returnVisits: await prisma.returnVisit.count({
      where: { deletedAt: null },
    }),
    holidays: await prisma.holiday.count(),
    projectsCreatedThisRun: projectsCreated,
  };

  console.log("Seed DEMO completato.");
  console.log(JSON.stringify(counts, null, 2));
  console.log("Utenti demo creati (mustChangePassword=true). Le password non vengono stampate.");
  console.log("  admin@local.test (ADMIN)");
  console.log("  operations@local.test (OPERATIONS_MANAGER)");
  console.log("  planner@local.test (PLANNER)");
  console.log("  marta@local.test (PLANNER)");
  console.log("  installatore@local.test (INSTALLATORE)");
  console.log("  hs@local.test (HS_USER)");
  console.log("  viewer@local.test (VIEWER)");
  console.log("  alfa@local.test (INSTALLATORE_ADMIN)");
  console.log("  beta@local.test (INSTALLATORE_ADMIN)");
  console.log(
    "Commesse E2E: COM-2026-001 (Green Light), COM-2026-002 (conflitto), COM-2026-004 (IN_PROPOSTA).",
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
