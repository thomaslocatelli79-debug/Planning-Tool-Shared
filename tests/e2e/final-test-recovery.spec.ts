import { expect, test } from "@playwright/test";
import { loginReady, logout } from "./helpers";

test.describe("FINAL TEST recovery E2E", () => {
  test("FIX 1 — CAMBIA PLANNING: causa obbligatoria, Note senza minimo 10", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator("button[draggable='true']")
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    await chip.click();
    const openBtn = page.getByTestId("cambia-planning-open").first();
    await expect(openBtn).toBeVisible();
    await openBtn.click();
    await expect(page.getByTestId("cambia-planning-panel")).toBeVisible();
    await expect(page.getByLabel(/Replanning cause/i)).toBeVisible();
    await expect(page.getByText(/almeno 10 caratteri/i)).toHaveCount(0);
    const note = page.locator("#cambia-note");
    if (await note.count()) {
      await expect(note).toHaveAttribute("maxLength", /150|300|500/);
    }
  });

  test("FIX 2/5 — identità azienda primaria in Planning e Disponibilità", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    await expect(
      page.locator("select[name='fornitore'] option").filter({
        hasText: /Alfa Montaggi Nord|Installazioni Tecniche Riunite/i,
      }),
    ).not.toHaveCount(0);
    await page.goto("/disponibilita");
    await expect(
      page.getByText(/Alfa Montaggi Nord|Installazioni Tecniche Riunite/i).first(),
    ).toBeVisible();
  });

  test("FIX 6 — CONFERMA INSTALLAZIONE in alto sulla Scheda lavoro", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator("button[data-kind='ASSIGNMENT'][data-occupied='1']")
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    await chip.click();
    await expect(page.getByTestId("work-card")).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("work-card-top-actions")).toBeVisible();
    await expect(page.getByTestId("planner-confirm-top")).toBeVisible();
    await expect(page.getByTestId("cambia-planning-open").first()).toBeVisible();
  });

  test("FIX 7 — filtro fornitore/squadra non fa sparire occupancy", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const matrix = page.getByRole("region", { name: /Planning matrix/i });
    await expect(matrix).toBeVisible();
    const occupied = () =>
      page
        .getByRole("region", { name: /Planning matrix/i })
        .locator("button[data-occupied='1']");
    await expect(occupied().first()).toBeVisible({ timeout: 15000 });
    const before = await occupied().count();
    expect(before).toBeGreaterThan(0);
    const supplier = page.locator("select[name='fornitore']");
    const alfa = supplier.locator("option").filter({ hasText: /alfa/i }).first();
    const value = await alfa.getAttribute("value");
    if (value) {
      await supplier.selectOption(value);
      await page.getByRole("button", { name: /^Apply$/i }).click();
      await expect(occupied().first()).toBeVisible({ timeout: 15000 });
    }
    await page.goto("/planning");
    await expect(occupied().first()).toBeVisible({ timeout: 15000 });
  });

  test("FIX 8 — Impostazioni espone tempo automatico completamento", async ({
    page,
  }) => {
    await loginReady(page, "admin");
    await page.goto("/impostazioni");
    await expect(
      page.getByText(/Automatic project completion time/i),
    ).toBeVisible();
  });

  test("FIX 9 — Planner può aprire CAMBIA PLANNING", async ({ page }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator("button[draggable='true']")
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    await chip.click();
    await expect(page.getByTestId("cambia-planning-open").first()).toBeVisible();
    await page.getByTestId("cambia-planning-open").first().click();
    await expect(page.getByTestId("cambia-planning-panel")).toBeVisible();
    await expect(page.getByText(/non autorizzato/i)).toHaveCount(0);
  });

  test("FIX 11 — Installer Alfa non vede Beta in UI", async ({ page }) => {
    await loginReady(page, "alfa");
    await page.goto("/planning");
    await expect(page.getByText(/Beta Service Sud/i)).toHaveCount(0);
    await expect(page.getByText(/DEMO-BETA/i)).toHaveCount(0);
    await page.goto("/commesse");
    await expect(page.getByText(/DEMO-BETA/i)).toHaveCount(0);
    await page.goto("/disponibilita");
    await expect(page.getByText(/Beta Service Sud/i)).toHaveCount(0);
    await logout(page);
  });

  test("FIX 12 — Installer scheda operativa read-only", async ({ page }) => {
    await loginReady(page, "installer");
    await page.goto("/commesse");
    const link = page.getByRole("link", { name: /COM-|DEMO-/i }).first();
    if (await link.count()) {
      await link.click();
      const operativa = page.getByRole("link", { name: /operational sheet/i }).first();
      if (await operativa.count()) {
        await operativa.click();
      }
      await expect(page.getByRole("button", { name: /save operational sheet/i })).toHaveCount(0);
    }
  });

  test("FIX 13 — Installer vede PROPONI MODIFICA", async ({ page }) => {
    await loginReady(page, "installer");
    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator('button[aria-label*=":"]')
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    await chip.click();
    await expect(page.getByTestId("work-card")).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("button", { name: /propose a change/i })).toBeVisible();
    await expect(page.getByTestId("cambia-planning-open")).toHaveCount(0);
  });

  test("FIX 10 — fornitore obbligatorio per Installatore non è facoltativo", async ({
    page,
  }) => {
    await loginReady(page, "admin");
    await page.goto("/utenti");
    const role = page.locator("#role");
    await expect(role).toBeVisible();
    await role.selectOption("INSTALLATORE");
    const fornitoreField = page.locator("label[for='supplierId']");
    await expect(fornitoreField).toBeVisible();
    await expect(fornitoreField).toContainText("*");
    await expect(fornitoreField).not.toContainText(/facoltativo/i);
  });
});
