import { expect, test } from "@playwright/test";
import { loginReady, logout } from "./helpers";

test.describe("Test notes #001–#011 E2E", () => {
  test("B — Planning apre a 4 settimane", async ({ page }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const weeks = page.locator('select[name="settimane"]');
    await expect(weeks).toHaveValue("4");
    await expect(weeks.locator("option")).toHaveCount(4);
  });

  test("C — celle multi-giorno hanno data-occupied", async ({ page }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const occupied = page.locator("button[data-occupied='1']");
    await expect(occupied.first()).toBeVisible({ timeout: 15000 });
  });

  test("L — legenda include gli stati visibili e il Manuale", async ({ page }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const legend = page.getByLabel(/matrix status legend/i);
    await expect(legend).toBeVisible();
    await expect(legend.getByText(/Preplanning/i)).toBeVisible();
    await expect(legend.getByText(/Confirmed/i)).toBeVisible();
    await expect(legend.getByText(/Green Light/i)).toHaveCount(0);
    await expect(legend.getByText(/Waiting for customer/i)).toBeVisible();
    await expect(legend.getByText(/To verify/i)).toBeVisible();
    await page.goto("/manuale");
    await expect(page.getByRole("heading", { name: /Operational manual/i })).toBeVisible();
    await expect(page.getByText(/Material to be delivered/i)).toBeVisible();
  });

  test("I — Installatore vede solo proposta, non modifica scheda/problemi", async ({
    page,
  }) => {
    await loginReady(page, "installer");
    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator('button[aria-label*=":"]')
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    await chip.click();
    await expect(page.getByTestId("work-card")).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("richieste-modifica")).toBeVisible();
    await expect(page.getByTestId("cambia-planning-open")).toHaveCount(0);
    await page.getByTestId("richieste-modifica").getByRole("button", { name: /PROPOSE A CHANGE/i }).click();
    await expect(page.getByText(/proposed duration/i)).toBeVisible();
    await logout(page);
  });

  test("D — chip planner trascinabile, conferma senza DIGITA CAMBIA", async ({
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
    if (await openBtn.isVisible().catch(() => false)) {
      await openBtn.click();
      await expect(page.getByTestId("cambia-planning-panel")).toBeVisible();
      await expect(page.getByText(/Digita CAMBIA/i)).toHaveCount(0);
      await expect(page.getByLabel(/Replanning cause/i)).toBeVisible();
    }
  });

  test("K — cella vuota offre Altro / non commessa", async ({ page }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const empty = page.getByRole("button", { name: /Create preplanning/i }).first();
    await expect(empty).toBeVisible({ timeout: 15000 });
    await empty.click();
    const other = page.getByRole("button", { name: /Other \/ non-project/i });
    await expect(other).toBeVisible();
    await other.click();
    const category = page.locator('select[name="category"]');
    await expect(category).toBeVisible();
    await expect(category.locator('option[value="FERIE"]')).toHaveCount(1);
    await expect(category.locator('option[value="MALATTIA"]')).toHaveCount(1);
    await expect(category.locator('option[value="FORMAZIONE"]')).toHaveCount(1);
    await expect(category.locator('option[value="SERVICE"]')).toHaveCount(1);
    await expect(category.locator('option[value="ALTRO"]')).toHaveCount(1);
  });

  test("J — pagina Fornitori offre Cancella", async ({ page }) => {
    await loginReady(page, "admin");
    await page.goto("/fornitori");
    await expect(page.getByRole("button", { name: /^Delete$/i }).first()).toBeVisible();
  });
});
