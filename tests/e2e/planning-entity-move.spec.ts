import { expect, test } from "@playwright/test";
import { loginReady } from "./helpers";

test.describe("Planning entity MOVE — Scheda e target", () => {
  test("click Ritorno/Snag mostra intervento selezionato e CAMBIA PLANNING sul target", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const matrix = page.getByRole("region", { name: /Planning matrix/i });
    await expect(matrix).toBeVisible({ timeout: 15000 });

    const ritorno = matrix.locator('button[data-kind="RETURN"]').first();
    if (await ritorno.count()) {
      await expect(ritorno).toHaveAttribute("draggable", "true");
      await expect(ritorno).toHaveAttribute("data-target-type", /RETURN|SNAG/);
      await expect(ritorno).not.toHaveAttribute("data-target-id", "");
      await ritorno.click();
      await expect(page.getByTestId("work-card")).toBeVisible({ timeout: 15000 });
      await expect(page.getByTestId("selected-intervention")).toBeVisible();
      await expect(page.getByTestId("main-project-dates-readonly")).toBeVisible();
      const openBtn = page.getByTestId("cambia-planning-open").first();
      await expect(openBtn).toBeVisible();
      await expect(openBtn).toHaveText(/CHANGE PLANNING — INTERVENTION/i);
      await openBtn.click();
      await expect(page.getByTestId("cambia-planning-panel")).toBeVisible();
      await expect(page.getByTestId("cambia-planning-target-type")).toHaveValue(
        /RETURN|SNAG/,
      );
      await expect(page.getByTestId("cambia-planning-target-id")).not.toHaveValue("");
      await page.getByRole("button", { name: /^Cancel$/i }).first().click();
    }

    const main = matrix.locator('button[data-kind="ASSIGNMENT"]').first();
    if (await main.count()) {
      await main.click();
      await expect(page.getByTestId("work-card")).toBeVisible({ timeout: 15000 });
      await expect(page.getByTestId("selected-intervention")).toHaveCount(0);
      const openBtn = page.getByTestId("cambia-planning-open").first();
      if (await openBtn.isVisible().catch(() => false)) {
        await expect(openBtn).toHaveAttribute("data-target-type", "MAIN_ASSIGNMENT");
        await openBtn.click();
        await expect(page.getByTestId("cambia-planning-panel")).toBeVisible();
        await expect(page.getByTestId("cambia-planning-target-type")).toHaveValue(
          "MAIN_ASSIGNMENT",
        );
      }
    }
  });

  test("chip Ferie/blocco e Return restano draggable; Annulla/Rimuovi presenti", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const matrix = page.getByRole("region", { name: /Planning matrix/i });
    await expect(matrix).toBeVisible({ timeout: 15000 });

    const block = matrix.locator('button[data-kind="AVAILABILITY"]').first();
    if (await block.count()) {
      await expect(block).toHaveAttribute("draggable", "true");
      await block.click();
      await expect(page.getByTestId("remove-capacity-block-panel")).toBeVisible();
      await expect(page.getByTestId("remove-block-submit")).toBeVisible();
    }

    const ritorno = matrix.locator('button[data-kind="RETURN"]').first();
    if (await ritorno.count()) {
      await ritorno.click();
      const cancel = page.getByTestId("cancel-return-submit");
      if (await cancel.count()) {
        await expect(cancel).toBeVisible();
      }
    }
  });
});
