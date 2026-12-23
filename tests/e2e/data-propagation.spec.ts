import { test, expect } from "@playwright/test";
import { loginReady } from "./helpers";

/**
 * Cross-screen consistency: matrix block code must match work-card header
 * after open → close → reopen via deep link.
 */
test.describe("Data propagation cross-screen", () => {
  test("matrix block code matches work card after reopen", async ({ page }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    await expect(
      page.getByRole("region", { name: /planning matrix/i }),
    ).toBeVisible({ timeout: 15000 });

    const block = page.locator("[data-project-id]").first();
    await expect(block).toBeVisible({ timeout: 10000 });

    const projectId = await block.getAttribute("data-project-id");
    const code = await block.getAttribute("data-project-code");
    expect(projectId).toBeTruthy();
    expect(code).toBeTruthy();

    await block.click();
    const card = page.getByTestId("work-card");
    await expect(card).toBeVisible({ timeout: 15000 });
    await expect(card.getByRole("heading", { name: code! })).toBeVisible();

    await page.getByRole("button", { name: "Close" }).click();
    await expect(card).toHaveCount(0);

    await page.goto(`/planning?progetto=${projectId}`);
    const reopened = page.getByTestId("work-card");
    await expect(reopened).toBeVisible({ timeout: 15000 });
    await expect(reopened.getByRole("heading", { name: code! })).toBeVisible();

    await page.goto("/da-fare");
    await expect(page.getByRole("heading", { name: /to-do/i })).toBeVisible();
  });
});
