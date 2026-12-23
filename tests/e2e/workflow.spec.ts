import { test, expect, type Page } from "@playwright/test";
import {
  completeSchedaOperativa,
  daysFromNowIso,
  loginReady,
  openSection,
  tomorrowIso,
} from "./helpers";

/** Codice univoco per il giro serial (evita collisioni tra retry). */
let e2eCode = "";

async function openProjectByCode(page: Page, code: string) {
  await page.goto(`/commesse?q=${encodeURIComponent(code)}&vista=tutte`);
  await page.getByRole("link", { name: new RegExp(code, "i") }).first().click();
  await expect(page.getByRole("heading", { name: new RegExp(code, "i") })).toBeVisible();
}

test.describe.serial("Workflow operativo v4.1", () => {
  test("creazione commessa e compilazione Scheda operativa", async ({ page }) => {
    e2eCode = `E2E-${Date.now().toString(36).toUpperCase()}`;
    await loginReady(page, "planner");
    await page.goto("/commesse/nuova");

    const form = page.locator("#contenuto");
    await form.locator("#code").fill(e2eCode);
    await form.locator("#title").fill("Installazione porte demo E2E");
    await form.locator("#customerName").fill("Cliente Demo E2E S.r.l.");
    await form.locator("#siteAddress").fill("Via dei Test 1");
    await form.locator("#zipCode").fill("20100");
    await form.locator("#city").fill("Milano");
    await form.locator("#province").selectOption("MI");
    await form.locator("#contactName").fill("Mario Rossi");
    await form.locator("#contactPhone").fill("+39 02 1234567");
    await form.locator("#customerTargetDate").fill(daysFromNowIso(21));
    await form.locator("#earliestDate").fill(tomorrowIso());
    await form.locator("#latestDate").fill(daysFromNowIso(40));
    await form.locator("#description").fill("Commessa creata dal test end-to-end.");
    await page.getByRole("button", { name: /create project/i }).click();

    await page.waitForURL(/\/commesse\/[^/?]+/);
    await expect(page.getByRole("heading", { name: new RegExp(e2eCode, "i") })).toBeVisible();

    await completeSchedaOperativa(page);
    await expect(
      page.getByText(/blocking requirements:\s*complete|operational sheet complete/i).first(),
    ).toBeVisible();
  });

  test("Check coerente con Scheda operativa (niente checklist storica)", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await openProjectByCode(page, e2eCode);

    await openSection(page, /^operational sheet$/i);
    await expect(
      page.getByText(/blocking requirements:\s*complete|operational sheet complete/i).first(),
    ).toBeVisible();

    await page.getByRole("button", { name: /project check/i }).click();
    await expect(page.getByRole("heading", { name: /project check/i })).toBeVisible();
    // Non devono comparire le vecchie voci bloccanti della checklist storica
    await expect(page.getByText(/accesso al cantiere autorizzato/i)).toHaveCount(0);
    await expect(page.getByText(/documentazione hse approvata/i)).toHaveCount(0);
    await expect(page.getByText(/scheda operativa:/i)).toHaveCount(0);
    // Possono mancare solo cose fuori scheda (cliente / date / squadra)
    await expect(
      page.getByText(/contact the customer|official dates missing|assign a crew|customer not confirmed/i).first(),
    ).toBeVisible();
    await page.getByRole("button", { name: /^close$/i }).click();
  });

  test("dati tecnici e chat di commessa", async ({ page }) => {
    await loginReady(page, "planner");
    await openProjectByCode(page, e2eCode);

    await openSection(page, /^technical data$/i);
    await expect(page.getByText(/technical sheet|installation type|technical data/i).first()).toBeVisible();
    const saveTech = page.getByRole("button", { name: /save technical sheet/i }).first();
    if (await saveTech.isVisible().catch(() => false)) {
      await saveTech.click();
    }

    await openSection(page, /^project chat$/i);
    await expect(page.getByText(/current planning/i).first()).toBeVisible();
  });

  test("segnalazione problema (Planner; Installatore non può mutare)", async ({ page }) => {
    await loginReady(page, "planner");
    await openProjectByCode(page, "COM-2026-001");
    await openSection(page, /^issues$/i);

    await page.locator("#issueCategory").selectOption({ index: 1 });
    await page.locator("#issueSeverity").selectOption("ALTA");
    await page.locator("#issueDescription").fill(
      "Accesso al cancello 2 bloccato da un camion: squadra in attesa.",
    );
    await page.getByLabel(/the issue affects planning/i).check();
    await page.getByRole("button", { name: /report issue/i }).click();
    await expect(
      page.getByText(/issue reported|recorded issues|accesso/i).first(),
    ).toBeVisible({ timeout: 20_000 });
  });

  test("Installatore non ha il form di creazione problemi", async ({ page }) => {
    await loginReady(page, "installer");
    await openProjectByCode(page, "COM-2026-001");
    await openSection(page, /^issues$/i);
    await expect(page.locator("#issueCategory")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /report issue/i })).toHaveCount(0);
  });
});
