import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { loginReady } from "./helpers";

const CONFLICT =
  "Another user has changed this data in the meantime. Reload the page to see the updated version.";

async function createProject(page: Page, code: string, title: string): Promise<string> {
  await page.goto("/commesse/nuova");
  await page.locator("#code").fill(code);
  await page.locator("#title").fill(title);
  await page.locator("#customerName").fill("P1 Customer");
  await page.locator("#siteAddress").fill("Via Roma 1");
  await page.locator("#city").fill("Milano");
  await page.locator("#province").selectOption("MI");
  await expect(page.locator("#region")).toHaveValue("Lombardia");
  await expect(page.locator("#macroArea")).toHaveValue("NORD");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.waitForURL(/\/commesse\/(?!nuova)[^/]+$/);
  return new URL(page.url()).pathname;
}

async function openEditors(contextA: BrowserContext, contextB: BrowserContext, projectPath: string) {
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();
  await Promise.all([
    pageA.goto(`${projectPath}/modifica`),
    pageB.goto(`${projectPath}/modifica`),
  ]);
  await expect(pageA.locator('input[name="version"]')).toHaveValue(/.+/);
  await expect(pageB.locator('input[name="version"]')).toHaveValue(/.+/);
  const versionA = await pageA.locator('input[name="version"]').inputValue();
  const versionB = await pageB.locator('input[name="version"]').inputValue();
  expect(versionA).toBe(versionB);
  return { pageA, pageB, version: versionA };
}

test.describe("P1 concurrent project save", () => {
  test("two signed-in sessions: first save wins, stale save conflicts", async ({ browser }) => {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const planner = await contextA.newPage();
    const operations = await contextB.newPage();
    await loginReady(planner, "planner");
    await loginReady(operations, "operations");

    const projectPath = await createProject(planner, "P1-E2E-A", "Original A");
    const editors = await openEditors(contextA, contextB, projectPath);
    await editors.pageA.locator("#title").fill("Session A title");
    await editors.pageB.locator("#title").fill("Session B title");
    await editors.pageA.getByRole("button", { name: "Save changes" }).click();
    await expect(editors.pageA.getByText("Project updated.")).toBeVisible();
    await editors.pageB.getByRole("button", { name: "Save changes" }).click();
    await expect(editors.pageB.getByText(CONFLICT)).toBeVisible();

    await editors.pageA.goto(projectPath);
    await expect(editors.pageA.getByText("Session A title").first()).toBeVisible();
    await expect(editors.pageA.getByText("Session B title")).toHaveCount(0);
    await editors.pageB.goto(`${projectPath}/modifica`);
    await expect(editors.pageB.locator('input[name="version"]')).toHaveValue(
      String(Number(editors.version) + 1),
    );
    await expect(editors.pageB.locator("#title")).toHaveValue("Session A title");

    await contextA.close();
    await contextB.close();
  });

  test("two signed-in sessions: the opposite save order also keeps one title", async ({
    browser,
  }) => {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const planner = await contextA.newPage();
    const operations = await contextB.newPage();
    await loginReady(planner, "planner");
    await loginReady(operations, "operations");

    const projectPath = await createProject(operations, "P1-E2E-B", "Original B");
    const editors = await openEditors(contextA, contextB, projectPath);
    await editors.pageA.locator("#title").fill("Later A title");
    await editors.pageB.locator("#title").fill("First B title");
    await editors.pageB.getByRole("button", { name: "Save changes" }).click();
    await expect(editors.pageB.getByText("Project updated.")).toBeVisible();
    await editors.pageA.getByRole("button", { name: "Save changes" }).click();
    await expect(editors.pageA.getByText(CONFLICT)).toBeVisible();

    await editors.pageB.goto(projectPath);
    await expect(editors.pageB.getByText("First B title").first()).toBeVisible();
    await expect(editors.pageB.getByText("Later A title")).toHaveCount(0);
    await editors.pageA.goto(`${projectPath}/modifica`);
    await expect(editors.pageA.locator("#title")).toHaveValue("First B title");
    await expect(editors.pageA.locator('input[name="version"]')).toHaveValue(
      String(Number(editors.version) + 1),
    );

    await contextA.close();
    await contextB.close();
  });

  test("two signed-in sessions submit overlapping saves", async ({ browser }) => {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const planner = await contextA.newPage();
    const operations = await contextB.newPage();
    await loginReady(planner, "planner");
    await loginReady(operations, "operations");

    const projectPath = await createProject(planner, "P1-E2E-RACE", "Original race");
    const editors = await openEditors(contextA, contextB, projectPath);
    await editors.pageA.locator("#title").fill("Overlap A");
    await editors.pageB.locator("#title").fill("Overlap B");
    await Promise.all([
      editors.pageA.getByRole("button", { name: "Save changes" }).click(),
      editors.pageB.getByRole("button", { name: "Save changes" }).click(),
    ]);
    await expect(editors.pageA.getByText(/Project updated\.|changed this data in the meantime/)).toBeVisible();
    await expect(editors.pageB.getByText(/Project updated\.|changed this data in the meantime/)).toBeVisible();

    const messageA = (await editors.pageA.locator("form p").first().textContent()) ?? "";
    const messageB = (await editors.pageB.locator("form p").first().textContent()) ?? "";
    const messages = [messageA, messageB];
    expect(messages.filter((message) => message.includes("Project updated."))).toHaveLength(1);
    expect(messages.filter((message) => message.includes("changed this data in the meantime"))).toHaveLength(1);

    await editors.pageA.goto(`${projectPath}/modifica`);
    const title = await editors.pageA.locator("#title").inputValue();
    expect(["Overlap A", "Overlap B"]).toContain(title);
    await expect(editors.pageA.locator('input[name="version"]')).toHaveValue(
      String(Number(editors.version) + 1),
    );

    await contextA.close();
    await contextB.close();
  });
});
