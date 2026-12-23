import { test, expect } from "@playwright/test";
import {
  ACCOUNTS,
  changePasswordIfRequired,
  login,
  loginReady,
  logout,
  NEW_PASSWORD,
} from "./helpers";

test.describe("Autenticazione", () => {
  test("1. login Admin e 2. cambio password iniziale", async ({ page }) => {
    await login(page, "admin");
    await page.waitForURL(/\/(planning|dashboard|cambio-password)/);

    await expect(page.getByText(/temporary password|new password/i).first()).toBeVisible();
    await changePasswordIfRequired(page, "admin");

    await expect(page).toHaveURL(/\/(planning|dashboard)/);
    await expect(
      page.getByRole("heading", { name: /planning|dashboard|panoramica|oggi|control tower/i }).first(),
    ).toBeVisible();

    // La nuova password funziona al login successivo.
    await logout(page);
    await page.locator("#identifier").fill(ACCOUNTS.admin.email);
    await page.locator("#password").fill(NEW_PASSWORD);
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await expect(page).toHaveURL(/\/(planning|dashboard)/);
  });

  test("un Viewer non puo' creare commesse", async ({ page }) => {
    await loginReady(page, "viewer");
    await page.goto("/commesse/nuova");
    await expect(page.getByText(/access denied/i).first()).toBeVisible();
  });
});
