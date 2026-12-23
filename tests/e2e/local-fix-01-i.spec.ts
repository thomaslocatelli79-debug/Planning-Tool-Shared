import { expect, test } from "@playwright/test";
import { loginReady } from "./helpers";

test.describe("LOCAL FIX 01-I — focus, PDF, mail", () => {
  test("Planning dal deep-link evidenzia la cella e non apre il pannello", async ({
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
    expect(projectId).toBeTruthy();

    await page.goto(`/commesse/${projectId}`);
    await page.getByTestId("planning-from-commission").click();
    await expect(page).toHaveURL(/\/planning\?/);
    const focus = page.locator('[data-planning-focus="1"]');
    if (await focus.count()) {
      await expect(focus).toBeVisible();
      await expect(page.getByTestId("work-card")).toHaveCount(0);
      await page
        .locator(`button[data-project-id="${projectId}"][data-kind="ASSIGNMENT"]`)
        .first()
        .click();
      await expect(page.getByTestId("work-card")).toBeVisible();
    } else {
      await expect(page.getByTestId("planning-focus-banner")).toBeVisible();
      await expect(page.getByTestId("work-card")).toHaveCount(0);
    }
  });

  test("CREA PDF apre l'anteprima dalla commessa e dalla Scheda in Planning", async ({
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
    await chip.click();
    await expect(page.getByTestId("work-card")).toBeVisible();
    await page.getByTestId("scheda-crea-pdf").click();
    await expect(page.getByTestId("pdf-preview")).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId("pdf-preview-frame")).toBeVisible();
    await expect(page.getByTestId("pdf-preview-save")).toBeVisible();
    await expect(page.getByTestId("pdf-preview-print")).toBeVisible();
    await page.getByTestId("pdf-preview-close").click();
    await expect(page.getByTestId("pdf-preview")).toHaveCount(0);

    await page.goto(`/commesse/${projectId}`);
    await page.getByTestId("scheda-crea-pdf").click();
    await expect(page.getByTestId("pdf-preview")).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId("pdf-preview-save")).toHaveAttribute("download", /.+/);
    await page.getByTestId("pdf-preview-close").click();
  });

  test("Scheda Master Mail mostra il completamento e l'email post vendita", async ({
    page,
  }) => {
    await loginReady(page, "admin");
    await page.goto("/personalizzazione");
    await expect(page.getByTestId("master-mail-COMPLETION")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Work completed" })).toBeVisible();
    await expect(page.getByTestId("post-sales-email-setting")).toBeVisible();
    await expect(page.getByTestId("master-mail-PREPLANNING")).toBeVisible();
    await expect(page.getByTestId("master-mail-INSTALLATION_PLANNED")).toBeVisible();
    await expect(page.getByTestId("master-mail-CUSTOMER_PROBLEM")).toBeVisible();
  });
});
