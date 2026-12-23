import { expect, test, type Page } from "@playwright/test";
import { loginReady } from "./helpers";

async function itemTitles(page: Page): Promise<string[]> {
  return page.locator("ul li h2").allTextContents();
}

async function chipTotal(page: Page): Promise<number> {
  const chips = await page.locator("span.rounded-full").allTextContents();
  return chips.reduce((sum, text) => sum + Number(text.match(/(\d+)\s*$/)?.[1] ?? 0), 0);
}

async function loginMarta(page: Page) {
  const passwords = ["Planner123!", "NuovaPassword1!"];
  for (const password of passwords) {
    await page.goto("/login");
    await page.locator("#identifier").fill("marta@local.test");
    await page.locator("#password").fill(password);
    await page.getByRole("button", { name: /^sign in$/i }).click();
    try {
      await page.waitForURL(/\/(planning|dashboard|cambio-password)/, { timeout: 8_000 });
      if (page.url().includes("/cambio-password")) {
        await page.locator("#currentPassword").fill(password);
        await page.locator("#newPassword").fill("NuovaPassword1!");
        await page.locator("#confirmPassword").fill("NuovaPassword1!");
        await page.getByRole("button", { name: /save the new password/i }).click();
        await page.waitForURL(/\/(planning|dashboard)/);
      }
      return;
    } catch {
      // The other password is tried next.
    }
  }
  throw new Error("Login failed for marta@local.test");
}

test("planners filter personal to-dos without changing the shared list", async ({ browser }) => {
  const plannerContext = await browser.newContext();
  const martaContext = await browser.newContext();
  const installerContext = await browser.newContext();
  const planner = await plannerContext.newPage();
  const marta = await martaContext.newPage();
  const installer = await installerContext.newPage();

  await loginReady(planner, "planner");
  await loginMarta(marta);
  await loginReady(installer, "installer");

  await planner.goto("/da-fare");
  await expect(planner.getByRole("heading", { name: "To-do" })).toBeVisible();
  await expect(planner.getByRole("link", { name: "All To-Dos" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const allTitles = await itemTitles(planner);
  expect(allTitles.length).toBeGreaterThan(0);
  expect(await chipTotal(planner)).toBe(allTitles.length);
  const sharedTitles = ["Readiness incomplete", "Conflict to resolve", "Open issue"];
  const sharedOnAll = sharedTitles.filter((title) => allTitles.includes(title));

  await planner.getByRole("link", { name: "My To-Dos" }).click();
  await expect(planner).toHaveURL(/\/da-fare\?scope=mine/);
  await expect(planner.getByRole("link", { name: "My To-Dos" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const mineTitles = await itemTitles(planner);
  for (const title of sharedOnAll) {
    expect(mineTitles).not.toContain(title);
  }
  expect(mineTitles.length).toBeGreaterThan(0);
  expect(await chipTotal(planner)).toBe(mineTitles.length);
  expect(mineTitles.every((title) => allTitles.includes(title))).toBe(true);

  const open = planner.getByRole("link", { name: /^(Open|Review|Record contact|Assign|Plan|Convert|Complete checklist)$/ }).first();
  await open.click();
  await expect(planner).toHaveURL(/\/planning\?progetto=/);

  await planner.goto("/da-fare");
  expect(await itemTitles(planner)).toEqual(allTitles);

  await marta.goto("/da-fare?scope=mine");
  await expect(marta.getByText("No personal to-dos")).toBeVisible();
  await expect(marta.locator("ul li h2")).toHaveCount(0);
  await marta.getByRole("link", { name: "Show All To-Dos" }).click();
  await expect(marta).toHaveURL(/\/da-fare$/);
  await expect(marta.getByRole("heading", { name: "To-do" })).toBeVisible();
  expect(await itemTitles(marta)).toEqual(allTitles);

  await installer.goto("/da-fare");
  await expect(installer.getByText("DEMO-ALFA-PRE-01")).toHaveCount(0);
  await installer.goto("/da-fare?scope=mine");
  await expect(installer.getByText("DEMO-ALFA-PRE-01")).toHaveCount(0);
  await expect(installer.getByText("No personal to-dos")).toBeVisible();

  await plannerContext.close();
  await martaContext.close();
  await installerContext.close();
});
