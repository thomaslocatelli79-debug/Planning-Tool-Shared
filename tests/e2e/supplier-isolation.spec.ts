import { test, expect } from "@playwright/test";
import { loginReady, logout } from "./helpers";

test.describe("Isolamento multi-fornitore E2E", () => {
  test("Installatore non vede URL fornitore altrui nella matrice", async ({ page }) => {
    await loginReady(page, "installer");
    // Tentativo di forzare un supplierId arbitrario via query
    await page.goto("/planning?fornitore=fornitore-inesistente-xyz");
    await expect(page.getByText(/view filtered to your supplier/i)).toBeVisible();
    // Non deve mostrare errore tecnico grezzo
    await expect(page.getByText(/prisma|sqlite|stack/i)).toHaveCount(0);
  });

  test("Admin mantiene visibilita' globale Planning", async ({ page }) => {
    await loginReady(page, "admin");
    await page.goto("/planning");
    await expect(page.getByRole("heading", { name: /planning/i }).first()).toBeVisible();
    await expect(page.getByText(/view filtered to your supplier/i)).toHaveCount(0);
    await logout(page);
  });

  test("INSTALLATORE_ADMIN Alfa non vede KPI/squadre del fornitore Beta", async ({
    page,
  }) => {
    await loginReady(page, "alfa");
    await page.goto("/kpi");
    // Alfa ha kpi.visualizza ma non deve vedere etichette del fornitore Beta
    await expect(page.getByText(/DEMO-BETA|XYZ|beta@local/i)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Installed Products" })).toBeVisible();
    await expect(page.getByLabel("Installation contractor")).toHaveCount(0);
    await page.goto("/kpi?fornitore=fornitore-beta-inesistente");
    await expect(page.getByText(/DEMO-BETA|XYZ|beta@local/i)).toHaveCount(0);
    await page.goto("/squadre");
    await expect(page.getByText(/view filtered to your supplier|Crews/i).first()).toBeVisible();
    await expect(page.getByText(/DEMO-BETA/i)).toHaveCount(0);
    await page.goto("/disponibilita");
    await expect(page.getByText(/DEMO-BETA/i)).toHaveCount(0);
    await logout(page);
  });

  test("HS_USER non accede a Personalizzazione / Utenti", async ({ page }) => {
    await loginReady(page, "hs");
    await page.goto("/personalizzazione");
    await expect(page).toHaveURL(/\/(403|planning|dashboard|da-fare)/);
    await page.goto("/utenti");
    await expect(page).toHaveURL(/\/(403|planning|dashboard|da-fare)/);
    await logout(page);
  });
});
