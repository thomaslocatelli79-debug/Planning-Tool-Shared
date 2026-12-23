import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  PRODUCT_NAME,
  PRODUCT_NAME_DOCUMENT_HEADER,
  WINDOWS_BUNDLE_IDENTIFIER,
  WINDOWS_DATA_FOLDER,
  WINDOWS_INSTALL_PRODUCT_NAME,
  WINDOWS_MAIN_BINARY,
  WINDOWS_NSIS_DISPLAY_NAME,
  WINDOWS_NSIS_TEMPLATE,
  WINDOWS_SETUP_ARTIFACT,
  pageTitle,
} from "@/lib/domain/product-branding";
import { SETTING_KEYS } from "@/lib/domain/settings";
import {
  STARTUP_USER_ERROR,
  buildHealthPayload,
  packagedLegacyDbCandidates,
  resolveDesktopPaths,
} from "@/lib/domain/desktop-runtime";
import { can } from "@/lib/domain/permissions";
import { DEFAULT_CUSTOMER_MAIL_TEMPLATES } from "@/lib/domain/customer-mail";

const root = process.cwd();

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("LOCAL FIX 01-G — branding visibile", () => {
  it("usa Planning Tool come nome prodotto", () => {
    expect(PRODUCT_NAME).toBe("Planning Tool");
    expect(PRODUCT_NAME_DOCUMENT_HEADER).toBe("PLANNING TOOL");
    expect(pageTitle("Accesso")).toBe("Accesso - Planning Tool");
    expect(pageTitle("")).toBe(PRODUCT_NAME);
  });

  it("login, header e metadata puntano al nome nuovo", () => {
    const login = read("src/app/login/page.tsx");
    const layout = read("src/app/layout.tsx");
    const shell = read("src/components/layout/app-shell-frame.tsx");
    expect(login).toContain("PRODUCT_NAME");
    expect(login).toContain('data-testid="product-name"');
    expect(layout).toContain("applicationName: PRODUCT_NAME");
    expect(layout).toContain("template: `%s - ${PRODUCT_NAME}`");
    expect(shell).toContain('data-testid="app-header-brand"');
    expect(shell).toContain("PRODUCT_NAME");
  });

  it("PDF e stampa usano il branding nuovo, non ETICHETTA_AZIENDA", () => {
    const pdfRoute = read("src/app/api/scheda-operativa/[id]/pdf/route.ts");
    const pdfRender = read("src/lib/services/scheda-pdf-render.ts");
    const stampa = read("src/app/(app)/commesse/[id]/stampa/page.tsx");
    expect(pdfRoute).toContain("renderSchedaPdfBuffer");
    expect(pdfRender).toContain("PRODUCT_NAME_DOCUMENT_HEADER");
    expect(stampa).toContain("PRODUCT_NAME");
    expect(SETTING_KEYS.companyLabel).toBe("ETICHETTA_AZIENDA");
  });

  it("wordmark SVG usa Planning Tool", () => {
    const svgs = [
      "public/brand/logo-horizontal.svg",
      "public/brand/logo-horizontal-dark.svg",
      "public/brand/logo-horizontal-light.svg",
      "public/brand/logo-light.svg",
      "public/brand/logo-dark.svg",
      "public/brand/logo-monochrome.svg",
      "public/brand/logo-mark.svg",
      "public/favicon.svg",
    ];
    for (const rel of svgs) {
      const svg = read(rel);
      expect(svg).toContain("Planning Tool");
    }
  });
});

describe("LOCAL FIX 01-G — identità Windows preservata", () => {
  it("non cambia cartella dati, identifier, crate e productName NSIS", () => {
    expect(WINDOWS_INSTALL_PRODUCT_NAME).toBe("Planning Tool");
    expect(WINDOWS_BUNDLE_IDENTIFIER).toBe("com.planningtool.app");
    expect(WINDOWS_DATA_FOLDER).toBe("PlanningTool");
    expect(WINDOWS_MAIN_BINARY).toBe("planning-tool");
    expect(WINDOWS_SETUP_ARTIFACT).toBe("PlanningTool-Setup.exe");

    const tauri = JSON.parse(read("src-tauri/tauri.conf.json")) as {
      productName: string;
      identifier: string;
      bundle: {
        shortDescription: string;
        longDescription: string;
        windows: {
          nsis: { startMenuFolder: string; template?: string };
        };
      };
    };
    expect(tauri.productName).toBe("Planning Tool");
    expect(tauri.identifier).toBe("com.planningtool.app");
    expect(tauri.bundle.windows.nsis.startMenuFolder).toBe(PRODUCT_NAME);
    expect(tauri.bundle.windows.nsis.template).toBe(WINDOWS_NSIS_TEMPLATE);
    expect(tauri.bundle.shortDescription).toBe("Planning Tool");
    expect(tauri.bundle.longDescription).toContain("Planning Tool");

    const cargo = read("src-tauri/Cargo.toml");
    expect(cargo).toMatch(/^name = "planning-tool"/m);
    expect(cargo).toContain('description = "Planning Tool"');

    const rust = read("src-tauri/src/lib.rs");
    expect(rust).toContain('const PRODUCT_FOLDER: &str = "PlanningTool"');
    expect(rust).toContain('.title("Planning Tool")');

    const splash = read("src-tauri/splash/index.html");
    expect(splash).toContain("<h1>Planning Tool</h1>");
    expect(splash).toContain("<title>Planning Tool</title>");
  });

  it("percorso DB operativo packaged resta %LOCALAPPDATA%\\PlanningTool\\data\\planner.db", () => {
    const paths = resolveDesktopPaths(
      {
        PLANNING_PACKAGED: "1",
        LOCALAPPDATA: "C:\\Users\\Example\\AppData\\Local",
      },
      "C:\\Program Files\\Planning Tool",
    );
    expect(paths.databaseFile.replace(/\\/g, "/")).toBe(
      "C:/Users/Example/AppData/Local/PlanningTool/data/planner.db",
    );
    expect(buildHealthPayload().service).toBe("planning-tool");
    expect(STARTUP_USER_ERROR).toContain(PRODUCT_NAME);
    const legacy = packagedLegacyDbCandidates({
      LOCALAPPDATA: "C:\\Users\\Example\\AppData\\Local",
    });
    expect(legacy.some((item) => item.includes("PlanningTool") && item.includes("import"))).toBe(
      true,
    );
    expect(
      legacy
        .filter((item) => /AppData\\Local/i.test(item))
        .every((item) => item.includes("PlanningTool") && item.includes("import")),
    ).toBe(true);
  });

  it("template NSIS separa DISPLAYNAME da PRODUCTNAME/UNINSTKEY", () => {
    expect(WINDOWS_NSIS_DISPLAY_NAME).toBe(PRODUCT_NAME);
    const nsis = read("src-tauri/windows/installer.nsi");
    expect(nsis).toContain('!define PRODUCTNAME "{{product_name}}"');
    expect(nsis).toContain(`!define DISPLAYNAME "${PRODUCT_NAME}"`);
    expect(nsis).toContain(
      '!define UNINSTKEY "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${PRODUCTNAME}"',
    );
    expect(nsis).toContain('Name "${DISPLAYNAME}"');
    expect(nsis).toContain(
      'WriteRegStr SHCTX "${UNINSTKEY}" "DisplayName" "${DISPLAYNAME}"',
    );
    expect(nsis).toContain(
      'CreateShortcut "$SMPROGRAMS\\$AppStartMenuFolder\\${DISPLAYNAME}.lnk"',
    );
    expect(nsis).toContain(
      'CreateShortcut "$DESKTOP\\${DISPLAYNAME}.lnk"',
    );
    expect(nsis).toContain(
      'Delete "$SMPROGRAMS\\${PRODUCTNAME}\\${PRODUCTNAME}.lnk"',
    );
    expect(nsis).toContain('placeholder\\${PRODUCTNAME}');
    expect(nsis).not.toContain('Name "${PRODUCTNAME}"');
    expect(nsis).not.toMatch(
      /WriteRegStr SHCTX "\$\{UNINSTKEY\}" "DisplayName" "\$\{PRODUCTNAME\}"/,
    );
  });
});

describe("LOCAL FIX 01-G — nessuna regressione funzionale", () => {
  it("Customer Mail resta definito e senza nome prodotto nel master", () => {
    expect(DEFAULT_CUSTOMER_MAIL_TEMPLATES.PREPLANNING.subject.length).toBeGreaterThan(0);
    expect(DEFAULT_CUSTOMER_MAIL_TEMPLATES.INSTALLATION_PLANNED.subject).toContain(
      "{{PROJECT_ID}}",
    );
    const blob = JSON.stringify(DEFAULT_CUSTOMER_MAIL_TEMPLATES);
    expect(blob).not.toContain("Planning Tool");
    expect(blob).not.toContain(PRODUCT_NAME);
  });

  it("RBAC Planner vs Installer invariato", () => {
    expect(can("PLANNER", "pianificazione.modifica")).toBe(true);
    expect(can("INSTALLATORE", "pianificazione.modifica")).toBe(false);
    expect(can("INSTALLATORE", "personalizzazione.gestisci")).toBe(false);
    expect(can("ADMIN", "personalizzazione.gestisci")).toBe(true);
  });
});
