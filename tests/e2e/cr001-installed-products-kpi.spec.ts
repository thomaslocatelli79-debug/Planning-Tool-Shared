import { expect, test } from "@playwright/test";
import { loginReady } from "./helpers";

test("KPI page shows the Installed Products management section", async ({ page }) => {
  await loginReady(page, "admin");
  await page.goto("/kpi");
  await expect(page.getByRole("heading", { name: "Installed Products" })).toBeVisible();
  await expect(page.getByText("Total Installed Units")).toBeVisible();
  await expect(page.getByText("Installed Product Types")).toBeVisible();
  await expect(page.getByText("Installation Contractors")).toBeVisible();
  await expect(page.getByText("Projects with Recorded Installations")).toBeVisible();
  await expect(
    page.getByText("Completed Projects Without Recorded Quantities", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Installation contractor")).toBeVisible();
  await expect(page.getByLabel("Product type")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Installed units by product type" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Installed units by installation contractor" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contractor and product breakdown" })).toBeVisible();
  await expect(page.getByText("No installed quantities in the selected period.").first()).toBeVisible();

  await page.locator("#dal").fill("2020-01-01");
  await page.locator("#al").fill("2020-01-31");
  await page.getByRole("button", { name: "Update KPIs" }).click();
  await expect(page.getByText("No installed quantities in the selected period.").first()).toBeVisible();
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page.getByRole("heading", { name: "Installed Products" })).toBeVisible();
});
