import { expect, test } from "@playwright/test";
import { loginReady, logout } from "./helpers";

/**
 * Golden path v4.1: Scheda di lavoro dalla matrice (Scheda operativa in sola lettura).
 */
test.describe("Golden path v4.1 Scheda di lavoro", () => {
  test("Planner e Installatore usano la Scheda di lavoro dalla matrice", async ({
    page,
  }) => {
    let clicks = 0;
    const click = async (locator: ReturnType<typeof page.locator>) => {
      clicks += 1;
      await locator.click();
    };

    await loginReady(page, "planner");
    await page.goto("/planning");
    await expect(page.getByRole("heading", { name: "Planning" })).toBeVisible();

    const matrixChip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator('button[aria-label^="Preplanning"], button[aria-label^="Waiting for customer"], button[aria-label^="Confirmed"], button[aria-label^="Ready"], button[aria-label^="Change request"], button[aria-label^="Snag"], button[aria-label^="At risk"], button[aria-label^="Return Visit"]')
      .first();

    await expect(matrixChip).toBeVisible({ timeout: 10000 });
    await click(matrixChip);
    await expect(page.getByTestId("work-card")).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Work card")).toBeVisible();
    await expect(page.getByText(/operational sheet/i).first()).toBeVisible();
    await expect(page.getByText("Readiness rapida")).toHaveCount(0);
    await expect(page.getByText(/comunicazione cliente|cliente/i).first()).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();

    await logout(page);
    await loginReady(page, "installer");
    await page.goto("/planning");

    const installerChip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator('button[aria-label*=":"]')
      .first();
    await expect(installerChip).toBeVisible({ timeout: 10000 });
    await click(installerChip);
    await expect(page.getByTestId("work-card")).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByRole("button", { name: /PROPOSE A CHANGE/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Accetta preplanning/i }),
    ).toHaveCount(0);

    expect(clicks).toBeLessThanOrEqual(8);
  });
});
