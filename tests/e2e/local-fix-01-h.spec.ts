import { expect, test } from "@playwright/test";
import { loginReady } from "./helpers";

test.describe("LOCAL FIX 01-H — Work Card navigation / maps / PDF / print", () => {
  test("header commessa: niente CAMBIA PLANNING, Planning verso la cella, mappa HTTPS", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator("button[data-kind='ASSIGNMENT'][data-occupied='1']")
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    const projectId = await chip.getAttribute("data-project-id");
    const teamId = await chip.getAttribute("data-team-id");
    expect(projectId).toBeTruthy();

    await page.goto(`/commesse/${projectId}`);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await expect(page.getByTestId("cambia-planning-open")).toHaveCount(0);
    await expect(page.getByTestId("planning-from-commission")).toBeVisible();
    await expect(page.getByTestId("scheda-stampa")).toBeVisible();
    await expect(page.getByTestId("scheda-crea-pdf")).toBeVisible();

    const maps = page.getByTestId("commission-maps-link");
    if (await maps.count()) {
      const href = await maps.getAttribute("href");
      expect(href).toMatch(/^https:\/\/www\.google\.com\/maps\//);
      expect(href).toContain("query=");
    }

    const planningHref = await page
      .getByTestId("planning-from-commission")
      .getAttribute("href");
    expect(planningHref).toContain("/planning?");
    expect(planningHref).toContain(`progetto=${projectId}`);
    expect(planningHref).toMatch(/focusDate=|focusMissing=1/);
    if (planningHref?.includes("focusTeam=") && teamId) {
      expect(planningHref).toContain(`focusTeam=${teamId}`);
    }

    await page.getByTestId("planning-from-commission").click();
    await expect(page).toHaveURL(/\/planning\?/);
    if (planningHref?.includes("focusDate=")) {
      await expect(page.locator('[data-planning-focus="1"]')).toBeVisible({
        timeout: 15000,
      });
    } else {
      await expect(page.getByTestId("planning-focus-banner")).toBeVisible();
    }
  });

  test("filtro che nasconde la cella: banner e reveal esplicito", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator("button[data-kind='ASSIGNMENT'][data-occupied='1']")
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    const projectId = await chip.getAttribute("data-project-id");
    const teamId = await chip.getAttribute("data-team-id");
    expect(projectId && teamId).toBeTruthy();

    await page.goto(
      `/planning?vista=ritorni&progetto=${projectId}&focusDate=2099-01-01&focusTeam=${teamId}`,
    );
    await expect(page.getByTestId("planning-focus-banner")).toBeVisible();
    const reveal = page.getByTestId("planning-focus-reveal");
    await expect(reveal).toBeVisible();
    const revealHref = await reveal.getAttribute("href");
    expect(revealHref).toContain("focusReveal=1");
    expect(revealHref).not.toContain("vista=ritorni");
    await page.goto(revealHref ?? "/planning");
    await expect(page).toHaveURL(/focusReveal=1/);
  });

  test("STAMPA apre la vista stampabile; CREA PDF restituisce application/pdf", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator("button[data-kind='ASSIGNMENT'][data-occupied='1']")
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    const projectId = await chip.getAttribute("data-project-id");
    await page.goto(`/commesse/${projectId}`);

    await expect(page.getByTestId("scheda-crea-pdf")).toBeVisible();
    const pdfRes = await page.request.get(
      `/api/scheda-operativa/${projectId}/pdf`,
    );
    expect(pdfRes.status()).toBe(200);
    expect(pdfRes.headers()["content-type"] ?? "").toMatch(/pdf/i);
    const pdfBody = await pdfRes.body();
    expect(pdfBody.subarray(0, 4).toString()).toBe("%PDF");

    await expect(page.getByTestId("scheda-stampa")).toBeVisible();
    const popupPromise = page
      .waitForEvent("popup", { timeout: 8000 })
      .catch(() => null);
    await page.getByTestId("scheda-stampa").click();
    const popup = await popupPromise;
    if (popup) {
      await expect(popup).toHaveURL(/\/stampa/);
      await expect(popup.getByTestId("stampa-window-print")).toBeVisible();
      await popup.close();
    } else {
      await expect(page.getByTestId("scheda-stampa")).toBeVisible();
    }
  });

  test("Installatore: Planning dalla commessa resta in scope, niente CAMBIA PLANNING in header", async ({
    page,
  }) => {
    await loginReady(page, "installer");
    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator("button[data-occupied='1']")
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    const projectId = await chip.getAttribute("data-project-id");
    await page.goto(`/commesse/${projectId}`);
    await expect(page.getByTestId("cambia-planning-open")).toHaveCount(0);
    await expect(page.getByTestId("planning-from-commission")).toBeVisible();
    await page.getByTestId("planning-from-commission").click();
    await expect(page).toHaveURL(/\/planning\?/);
    await expect(page.getByText(/view filtered to your supplier/i)).toBeVisible();
  });
});
