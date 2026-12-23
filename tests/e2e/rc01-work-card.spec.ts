import { expect, test } from "@playwright/test";
import { loginReady } from "./helpers";

test("planning matrix shows the Day heading and a return work card can scroll to its actions", async ({
  page,
}) => {
  await loginReady(page, "admin");
  await page.goto("/planning");
  await expect(page.getByRole("columnheader", { name: "Day" })).toBeVisible();
  await expect(page.getByText("Giorno", { exact: true })).toHaveCount(0);

  const chip = page.locator("[data-kind='RETURN']").first();
  await expect(chip).toBeVisible();
  await chip.click();

  const card = page.getByTestId("work-card");
  await expect(card).toBeVisible();
  const body = page.getByTestId("work-card-body");
  await expect(body).toBeVisible();
  const record = page.getByTestId("record-return-quantities");
  if (await record.count()) {
    await record.scrollIntoViewIfNeeded();
    await expect(record).toBeVisible();
    const box = await record.boundingBox();
    const viewport = page.viewportSize();
    expect(box).not.toBeNull();
    expect(viewport).not.toBeNull();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual((viewport?.height ?? 0) + 1);
  }

  await page.getByTestId("work-card-expand").click();
  await expect(card).toHaveAttribute("data-expanded", "1");
  if (await record.count()) {
    await record.scrollIntoViewIfNeeded();
    await expect(record).toBeVisible();
  }
});
