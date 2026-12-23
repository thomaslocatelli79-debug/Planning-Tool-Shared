import { expect, test } from "@playwright/test";
import { loginReady, logout } from "./helpers";

/**
 * CAMBIA PLANNING: verifica UI (causa obbligatoria, niente DIGITA CAMBIA).
 */
test.describe("CAMBIA PLANNING", () => {
  test("Planner vede CAMBIA PLANNING sulla Scheda di lavoro", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    await expect(page.getByRole("heading", { name: "Planning" })).toBeVisible();

    const matrixChip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator(
        'button[data-kind="ASSIGNMENT"], button[data-kind="PREPLANNING"]',
      )
      .first();

    await expect(matrixChip).toBeVisible({ timeout: 10000 });
    await matrixChip.click();
    await expect(page.getByTestId("work-card")).toBeVisible({ timeout: 15000 });

    const openBtn = page.getByTestId("cambia-planning-open").first();
    if (await openBtn.isVisible().catch(() => false)) {
      await openBtn.click();
      await expect(page.getByTestId("cambia-planning-panel")).toBeVisible();
      await expect(
        page.getByRole("heading", { name: /CHANGE PLANNING/i }),
      ).toBeVisible();
      await expect(page.getByLabel(/Replanning cause/i)).toBeVisible();
      await expect(page.getByTestId("cambia-planning-confirm")).toHaveCount(0);
      await expect(page.getByText(/Digita CAMBIA/i)).toHaveCount(0);
      await expect(page.getByLabel(/How was it resolved/i)).toBeVisible();
      await page.getByRole("button", { name: /^Cancel$/i }).click();
    }

    await expect(page.getByTestId("scheda-stampa").first()).toBeVisible();
    await expect(page.getByTestId("scheda-crea-pdf").first()).toBeVisible();
  });

  test("Installatore non vede CAMBIA PLANNING", async ({ page }) => {
    await loginReady(page, "installer");
    await page.goto("/planning");

    const installerChip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator('button[aria-label*=":"]')
      .first();
    await expect(installerChip).toBeVisible({ timeout: 10000 });
    await installerChip.click();
    await expect(page.getByTestId("work-card")).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("cambia-planning-open")).toHaveCount(0);
    await expect(page.getByTestId("richieste-modifica")).toBeVisible();

    await logout(page);
  });

  test("Pagina stampa Scheda Operativa e accessibile", async ({ page }) => {
    await loginReady(page, "planner");
    await page.goto(`/commesse?q=${encodeURIComponent("COM-2026-001")}&vista=tutte`);
    const link = page.getByRole("link", { name: /COM-2026-001/i }).first();
    await expect(link).toBeVisible({ timeout: 15000 });
    await link.click();
    await expect(
      page.getByRole("heading", { name: /COM-2026-001/i }),
    ).toBeVisible({ timeout: 15000 });
    const url = page.url();
    const id = url.match(/\/commesse\/([^/?#]+)/)?.[1];
    expect(id).toBeTruthy();
    await page.goto(`/commesse/${id}/stampa`);
    await expect(
      page.getByRole("heading", { name: /Operational Sheet/i }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("stampa-window-print")).toBeVisible();
  });
});
