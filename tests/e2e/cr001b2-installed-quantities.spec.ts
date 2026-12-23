import { expect, test } from "@playwright/test";
import { loginReady } from "./helpers";

test("close-activity and return-visit screens expose optional installed quantities", async ({
  page,
}) => {
  await loginReady(page, "admin");
  await page.goto("/personalizzazione");
  const products = page.getByRole("region", { name: "Products to Install" });
  if (!(await products.getByText("SECTIONAL_DOOR").isVisible().catch(() => false))) {
    await products.getByLabel("Code").fill("SECTIONAL_DOOR");
    await products.getByLabel("Label").fill("Sectional door");
    await products.getByRole("button", { name: /save option/i }).click();
    await expect(products.getByText("Sectional door")).toBeVisible();
  }

  await page.goto("/commesse?q=COM-2026-001&vista=tutte");
  await page.getByRole("link", { name: /COM-2026-001/i }).first().click();
  await page.getByRole("link", { name: "Technical data" }).click();
  const sectional = page.getByRole("checkbox", { name: "Sectional door" });
  if (!(await sectional.isChecked())) {
    await sectional.check();
  }
  await page.locator("#quantity_SECTIONAL_DOOR").fill("8");
  await page.getByRole("button", { name: "Save technical sheet" }).click();
  await expect(page.getByText("Technical data saved.")).toBeVisible();

  await page.getByRole("link", { name: "Summary" }).click();
  await expect(page.getByTestId("installed-products-overview")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Products installation overview" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Close the activity" })).toBeVisible();
  await expect(page.getByTestId("installed-products")).toBeVisible();
  await expect(page.getByTestId("planned-quantity-confirmation")).toBeVisible();
  await expect(page.getByTestId("planned-quantity-confirmation").getByText("Sectional door")).toBeVisible();
  await expect(page.getByText("Total proposed units")).toBeVisible();
  await expect(page.getByText("Confirm installed quantities")).toBeVisible();
  await expect(page.getByTestId("quantities-will-not-be-recorded")).toBeVisible();
  await page.getByRole("button", { name: "Change quantities" }).click();
  await expect(page.getByLabel("Actual installed quantity").first()).toHaveValue("8");
  await expect(page.getByRole("heading", { name: "Installed quantities" })).toBeVisible();
  await expect(page.getByText("Remaining units")).toBeVisible();
  await expect(page.getByRole("link", { name: "History" })).toBeVisible();

  await page.locator("#finalOutcome").selectOption("PARZIALE");
  await expect(page.getByLabel("Actual installed quantity").first()).toHaveValue("");

  await page.goto("/planning");
  const intervention = page
    .getByRole("region", { name: /Planning matrix/i })
    .locator('button[data-kind="RETURN"], button[data-kind="SNAG"]')
    .first();
  await expect(intervention).toBeVisible({ timeout: 15000 });
  await intervention.click();
  await expect(page.getByTestId("work-card")).toBeVisible();
  await expect(page.getByRole("button", { name: "Record installed quantities" })).toBeVisible();
});
