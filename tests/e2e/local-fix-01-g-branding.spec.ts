import { expect, test } from "@playwright/test";
import { loginReady } from "./helpers";

const PRODUCT_NAME = "Planning Tool";

test.describe("LOCAL FIX 01-G — rebranding visibile", () => {
  test("login mostra Planning Tool e il titolo browser", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByTestId("product-name")).toHaveText(PRODUCT_NAME);
    await expect(page.getByTestId("product-brand")).toHaveAttribute(
      "alt",
      PRODUCT_NAME,
    );
    await expect(page).toHaveTitle(new RegExp(PRODUCT_NAME));
  });

  test("header applicazione e titolo dopo login", async ({ page }) => {
    await loginReady(page, "planner");
    await expect(page.getByTestId("app-header-brand")).toBeVisible();
    await expect(page.getByTestId("app-header-brand")).toHaveAttribute(
      "alt",
      PRODUCT_NAME,
    );
    await expect(page).toHaveTitle(new RegExp(PRODUCT_NAME));
  });

  test("Planning, Work Card e Customer Mail restano operativi", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const matrix = page.getByRole("region", {
      name: /Planning matrix/i,
    });
    await expect(matrix).toBeVisible({ timeout: 15000 });
    const chip = matrix
      .locator("button[data-kind='ASSIGNMENT'][data-occupied='1']")
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    await chip.click();
    const card = page.getByTestId("work-card");
    await expect(card).toBeVisible({ timeout: 15000 });
    await expect(
      card.getByRole("button", { name: "PREDISPONI MAIL CLIENTE" }),
    ).toBeVisible();
  });

  test("RBAC: il Viewer non crea commesse", async ({ page }) => {
    await loginReady(page, "viewer");
    await page.goto("/commesse/nuova");
    await expect(page.getByText(/access denied/i).first()).toBeVisible();
  });
});
