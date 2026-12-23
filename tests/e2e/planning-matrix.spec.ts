import { test, expect } from "@playwright/test";
import { loginReady } from "./helpers";

test.describe("Planning Matrix v2", () => {
  test("Planner apre la home e vede la matrice", async ({ page }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    await expect(page.getByRole("heading", { name: /planning/i }).first()).toBeVisible();
    await expect(
      page.getByRole("region", { name: /planning matrix/i }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByLabel(/matrix status legend/i)).toBeVisible();
  });

  test("Installatore vede Planning filtrato e inbox Da fare", async ({ page }) => {
    await loginReady(page, "installer");
    await page.goto("/planning");
    await expect(page.getByText(/view filtered to your supplier/i)).toBeVisible();
    await page.goto("/da-fare");
    await expect(page.getByRole("heading", { name: /to-do/i })).toBeVisible();
  });

  test("Filtri rapidi e viste salvate rispondono", async ({ page }) => {
    await loginReady(page, "planner");
    await page.goto("/planning?vista=preplanning&settimane=8");
    await expect(page.getByRole("link", { name: /preplanning/i }).first()).toBeVisible();
    await page.goto("/planning?vista=ritorni");
    await expect(page.getByRole("heading", { name: /planning/i }).first()).toBeVisible();
  });
});
