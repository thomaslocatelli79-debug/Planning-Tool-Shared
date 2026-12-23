import { expect, test } from "@playwright/test";
import { loginReady } from "./helpers";

test("recorded installation quantities persist after a browser refresh", async ({ page }) => {
  await loginReady(page, "admin");
  await page.goto("/planning");
  const intervention = page
    .getByRole("region", { name: /Planning matrix/i })
    .locator('button[data-kind="RETURN"], button[data-kind="SNAG"]')
    .first();
  await expect(intervention).toBeVisible({ timeout: 15000 });
  await intervention.click();
  await expect(page.getByTestId("work-card")).toBeVisible();
  await page.getByTestId("work-card-expand").click();
  await expect(page.getByTestId("work-card")).toHaveAttribute("data-expanded", "1");
  await expect(page.getByRole("button", { name: "Record installed quantities" })).toBeVisible();

  await expect(page.getByLabel("Additional installed quantity").first()).toBeVisible();
  await page.getByLabel("Additional installed quantity").first().fill("2");
  await page.getByLabel("I confirm these quantities are work already carried out.").check();
  await page.getByTestId("work-card-body").evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await page.getByRole("button", { name: "Record installed quantities" }).click();
  await expect(page.getByText(/installed quantities recorded/i)).toBeVisible();

  await page.goto("/commesse?q=COM-2026-001&vista=tutte");
  await page.getByRole("link", { name: /COM-2026-001/i }).first().click();
  await expect(page.getByTestId("installed-products-overview")).toBeVisible();
  await expect(page.getByText("Installed units")).toBeVisible();
  await expect(page.getByTestId("installed-products-overview").getByText("2").first()).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("installed-products-overview")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Products installation overview" })).toBeVisible();
  await expect(page.getByText("Installed units")).toBeVisible();
  await expect(page.getByTestId("installed-products-overview").getByText("2").first()).toBeVisible();
});
