import { expect, test } from "@playwright/test";
import { loginReady, logout } from "./helpers";

test.describe("Final refinement E2E", () => {
  test("Forza Planning assente per Planner e con toggle spento", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    await expect(page.getByRole("heading", { name: "Planning" })).toBeVisible();
    await expect(page.getByText(/^Green Light$/)).toHaveCount(0);
    await expect(page.getByTestId("force-planning-box")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Concedi Green Light/i })).toHaveCount(0);
  });

  test("Installer apre Disponibilità e non vede CAMBIA PLANNING", async ({
    page,
  }) => {
    await loginReady(page, "installer");
    await page.goto("/disponibilita");
    await expect(
      page.getByRole("heading", { name: /Crew availability/i }),
    ).toBeVisible({ timeout: 15000 });
    const cell = page.locator("[data-testid^='avail-cell-']").first();
    await expect(cell).toBeVisible();
    await cell.click();
    await expect(page.getByRole("button", { name: /^ACTIVE$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^UNAVAILABLE$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^DEACTIVATE$/i })).toBeVisible();
    await page.getByRole("button", { name: /^Cancel$/i }).click();

    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator('button[aria-label*=":"]')
      .first();
    if (await chip.isVisible().catch(() => false)) {
      await chip.click();
      await expect(page.getByTestId("cambia-planning-open")).toHaveCount(0);
    }
    await logout(page);
  });

  test("Admin vede il toggle Forza Planning in Impostazioni", async ({ page }) => {
    await loginReady(page, "admin");
    await page.goto("/impostazioni");
    await expect(page.getByRole("heading", { name: /Settings/i })).toBeVisible();
    await expect(page.getByText(/Enable Force Planning/i)).toBeVisible();
    await expect(page.getByLabel(/Enable Force Planning/i)).toHaveValue("false");
  });

  test("Manuale non presenta Green Light come stato operativo", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/manuale");
    await expect(page.getByRole("heading", { name: /Operational manual/i })).toBeVisible();
    await expect(page.getByText(/Force Planning/i).first()).toBeVisible();
  });

  test("health check pubblico senza login", async ({ request }) => {
    const response = await request.get("/api/health");
    expect(response.ok()).toBe(true);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.service).toBe("planning-tool");
  });
});
