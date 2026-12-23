import { expect, test } from "@playwright/test";
import { loginReady } from "./helpers";

test("return visit quantity form keeps values after a validation failure and clears confirmation after save", async ({
  page,
}) => {
  await loginReady(page, "admin");
  await page.goto("/planning");
  await page.locator("[data-kind='RETURN']").first().click();

  const card = page.getByTestId("work-card");
  await expect(card).toBeVisible();
  const quantity = card.locator("input[name='installedQuantity']").first();
  await expect(quantity).toBeVisible();
  const remainingText = await card
    .getByText("Remaining", { exact: true })
    .locator("xpath=following-sibling::p[1]")
    .textContent();
  const remaining = Number((remainingText ?? "").trim());
  const confirm = card.getByRole("checkbox", {
    name: "I confirm these quantities are work already carried out.",
  });

  if (Number.isFinite(remaining) && remaining >= 0) {
    await quantity.fill(String(remaining + 1));
    await confirm.check();
    await card.getByTestId("record-return-quantities").click();
    await expect(card.getByText("The additional quantities exceed the planned quantities.")).toBeVisible();
    await expect(quantity).toHaveValue(String(remaining + 1));
    await expect(confirm).toBeChecked();
  }

  await quantity.fill("1");
  await confirm.check();
  if (Number.isFinite(remaining) && remaining < 1) {
    await card.getByTestId("over-quantity-confirm").check();
  }
  await card.getByTestId("record-return-quantities").click();
  await expect(card.getByText("Installed quantities recorded.")).toBeVisible();
  await expect(confirm).not.toBeChecked();
  await expect(card.getByTestId("over-quantity-confirm")).not.toBeChecked();
});
