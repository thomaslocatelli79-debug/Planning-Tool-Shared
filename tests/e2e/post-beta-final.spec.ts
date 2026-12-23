import { expect, test } from "@playwright/test";
import { loginReady, logout } from "./helpers";

test.describe("Post-beta final E2E", () => {
  test("M — Scheda di lavoro expand / restore / close", async ({ page }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator("button[data-occupied='1']")
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    await chip.click();
    const card = page.getByTestId("work-card");
    await expect(card).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("work-card-expand")).toBeVisible();
    await page.getByTestId("work-card-expand").click();
    await expect(card).toHaveAttribute("data-expanded", "1");
    await expect(page.getByRole("button", { name: /Back to the matrix/i })).toBeVisible();
    await page.getByTestId("work-card-restore").click();
    await expect(card).toHaveAttribute("data-expanded", "0");
    await page.getByTestId("work-card-close").click();
    await expect(card).toHaveCount(0);
  });

  test("F — Planner sees remove-from-planning; installer does not", async ({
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
    await expect(page.getByTestId("remove-from-planning-open")).toBeVisible();
    await page.getByTestId("work-card-close").click();
    await logout(page);

    await loginReady(page, "installer");
    await page.goto("/planning");
    const instChip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator('button[aria-label*=":"]')
      .first();
    await expect(instChip).toBeVisible({ timeout: 15000 });
    await instChip.click();
    await expect(page.getByTestId("work-card")).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("remove-from-planning-open")).toHaveCount(0);
    await expect(page.getByTestId("cambia-planning-open")).toHaveCount(0);
  });

  test("K — empty cell offers Ritorno and Snag distinct from Altro", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const empty = page.getByRole("button", { name: /Create preplanning/i }).first();
    await expect(empty).toBeVisible({ timeout: 15000 });
    await empty.click();
    await expect(page.getByRole("button", { name: /^Return Visit$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Snag$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Other \/ non-project/i })).toBeVisible();
    await page.getByRole("button", { name: /^Return Visit$/i }).click();
    await expect(
      page.getByText(/installation was not completed/i),
    ).toBeVisible();
    await page.getByRole("button", { name: /^Snag$/i }).click();
    await expect(page.getByText(/defect or non-conformity/i)).toBeVisible();
  });

  test("Manuale documents MOVE ≠ confirmation and Ritorno vs Snag", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/manuale");
    await expect(page.getByText(/does not confirm/i).first()).toBeVisible();
    await expect(page.getByText(/not a synonym of Return Visit/i)).toBeVisible();
    await expect(page.getByText(/HTTPS references/i)).toBeVisible();
  });
});
