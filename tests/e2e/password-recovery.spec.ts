import { test, expect } from "@playwright/test";
import { loginReady, logout } from "./helpers";

test.describe("Password recovery", () => {
  test("login mostra Password dimenticata e pagina generica", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("link", { name: /forgot password/i })).toBeVisible();
    await page.getByRole("link", { name: /forgot password/i }).click();
    await expect(page).toHaveURL(/\/password-dimenticata/);

    await page.locator("#identifier").fill("inesistente-xyz@example.invalid");
    await page.getByRole("button", { name: /send request/i }).click();
    await expect(
      page.getByText(/If the account exists, the request has been recorded/i),
    ).toBeVisible();
  });

  test("richiesta per account esistente ha lo stesso messaggio", async ({ page }) => {
    await page.goto("/password-dimenticata");
    // Non usare admin: il recupero Admin resetta la password verso la casella secondaria.
    await page.locator("#identifier").fill("planner@local.test");
    await page.getByRole("button", { name: /send request/i }).click();
    await expect(
      page.getByText(/If the account exists, the request has been recorded/i),
    ).toBeVisible();
  });

  test("Admin vede area utenti; non-Admin no", async ({ page }) => {
    await loginReady(page, "admin");
    await page.goto("/utenti");
    await expect(page.getByRole("heading", { name: /^users$/i })).toBeVisible();
    await expect(page.getByText(/reset password/i).first()).toBeVisible();
    await logout(page);

    await loginReady(page, "installer");
    await page.goto("/utenti");
    await expect(page.getByText(/access denied/i).first()).toBeVisible();
  });
});
