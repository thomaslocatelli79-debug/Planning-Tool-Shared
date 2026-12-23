import { test, expect } from "@playwright/test";
import { loginReady } from "./helpers";

test.describe("Mobile Installatore", () => {
  test("la home Planning Installatore e' utilizzabile su smartphone", async ({
    page,
  }) => {
    await loginReady(page, "installer");
    await expect(
      page.getByRole("heading", { name: /planning|dashboard|panoramica|oggi/i }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /projects|to-do|issues|crews/i }).first(),
    ).toBeVisible();
  });

  test("Installed Products KPI and project overview remain usable on a smartphone", async ({
    page,
  }) => {
    await loginReady(page, "admin");
    await page.goto("/kpi");
    await expect(page.getByRole("heading", { name: "Installed Products" })).toBeVisible();
    await expect(page.getByText("Total Installed Units")).toBeVisible();
    await expect(page.getByLabel("Product type")).toBeVisible();
    const kpiOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2,
    );
    expect(kpiOverflow).toBe(true);

    await page.goto("/commesse?q=COM-2026-001&vista=tutte");
    await page.getByRole("link", { name: /COM-2026-001/i }).first().click();
    await expect(page.getByTestId("installed-products-overview")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Close the activity" })).toBeVisible();
    await expect(page.getByTestId("installed-products")).toBeVisible();
    const projectOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2,
    );
    expect(projectOverflow).toBe(true);
  });
});
