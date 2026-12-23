import { expect, test } from "@playwright/test";
import { loginReady, logout, openSection } from "./helpers";

test("products to install can be added, saved and reopened", async ({ page }) => {
  await loginReady(page, "planner");
  await page.goto("/commesse?q=COM-2026-001&vista=tutte");
  await page.getByRole("link", { name: /COM-2026-001/i }).first().click();
  await openSection(page, /technical data/i);
  await expect(page.getByRole("heading", { name: "Products to Install" })).toBeVisible();
  await expect(page.getByText(/no product types have been configured/i)).toBeVisible();

  await logout(page);
  await loginReady(page, "admin");
  await page.goto("/personalizzazione");
  const products = page.getByRole("region", { name: "Products to Install" });
  await expect(products.getByRole("heading", { name: "Products to Install" })).toBeVisible();
  await products.getByLabel("Code").fill("SECTIONAL_DOOR");
  await products.getByLabel("Label").fill("Sectional door");
  await products.getByRole("button", { name: /save option/i }).click();
  await expect(products.getByText("Sectional door")).toBeVisible();

  await logout(page);
  await loginReady(page, "planner");
  await page.goto("/commesse?q=COM-2026-001&vista=tutte");
  await page.getByRole("link", { name: /COM-2026-001/i }).first().click();
  await openSection(page, /technical data/i);
  await page.getByRole("checkbox", { name: /sectional door/i }).check();
  await page.getByLabel("Quantity").fill("4");
  await page.getByRole("button", { name: /save technical sheet/i }).click();
  await expect(page.getByText(/technical data saved/i)).toBeVisible();

  await page.reload();
  await openSection(page, /technical data/i);
  await expect(page.getByRole("checkbox", { name: /sectional door/i })).toBeChecked();
  await expect(page.getByLabel("Quantity")).toHaveValue("4");
});
