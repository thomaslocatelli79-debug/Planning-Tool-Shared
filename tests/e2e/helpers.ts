import { expect, type Page } from "@playwright/test";

/** Password dopo il cambio obbligatorio al primo accesso. */
export const NEW_PASSWORD = "NuovaPassword1!";

export const ACCOUNTS = {
  admin: { email: "admin@local.test", temporary: "Admin123!" },
  operations: { email: "operations@local.test", temporary: "Operations123!" },
  planner: { email: "planner@local.test", temporary: "Planner123!" },
  installer: { email: "installatore@local.test", temporary: "Installer123!" },
  viewer: { email: "viewer@local.test", temporary: "Viewer123!" },
  alfa: { email: "alfa@local.test", temporary: "Alfa123!" },
  beta: { email: "beta@local.test", temporary: "Beta123!" },
  hs: { email: "hs@local.test", temporary: "Hs123!" },
} as const;

export type AccountKey = keyof typeof ACCOUNTS;

/** Memoria della password attuale per utente, valida per tutta la suite. */
const passwords = new Map<string, string>(
  Object.values(ACCOUNTS).map((account) => [account.email, account.temporary]),
);

async function submitLogin(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator("#identifier").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: /^sign in$/i }).click();
}

export async function login(page: Page, account: AccountKey) {
  const credentials = ACCOUNTS[account];
  const known = passwords.get(credentials.email) ?? credentials.temporary;
  const candidates = [...new Set([known, credentials.temporary, NEW_PASSWORD])];

  for (const password of candidates) {
    await submitLogin(page, credentials.email, password);
    try {
      await page.waitForURL(/\/(planning|dashboard|cambio-password)/, {
        timeout: 8_000,
      });
      passwords.set(credentials.email, password);
      return;
    } catch {
      // prova la password successiva
    }
  }

  throw new Error(`Login non riuscito per ${credentials.email}`);
}

export async function changePasswordIfRequired(page: Page, account: AccountKey) {
  if (!page.url().includes("/cambio-password")) return;

  const credentials = ACCOUNTS[account];
  const current = passwords.get(credentials.email) ?? credentials.temporary;

  await page.locator("#currentPassword").fill(current);
  await page.locator("#newPassword").fill(NEW_PASSWORD);
  await page.locator("#confirmPassword").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: /save the new password/i }).click();
  await page.waitForURL(/\/(planning|dashboard)/);
  passwords.set(credentials.email, NEW_PASSWORD);
}

export async function loginReady(page: Page, account: AccountKey) {
  await login(page, account);
  await changePasswordIfRequired(page, account);
  await expect(page).toHaveURL(/\/(planning|dashboard)/);
}

export async function logout(page: Page) {
  const logoutButton = page.getByRole("button", { name: /^sign out$/i });
  if (await logoutButton.isVisible().catch(() => false)) {
    await logoutButton.click();
  } else {
    await page.context().clearCookies();
    await page.goto("/login");
  }
  await page.waitForURL(/\/login/);
}

/** Compila la Scheda operativa (fonte unica per Check / Planning). */
export async function completeSchedaOperativa(page: Page) {
  await openSection(page, /^operational sheet$/i);
  await expect(
    page.getByRole("heading", { name: /operational sheet/i }).first(),
  ).toBeVisible();

  if (
    await page
      .getByText(/blocking requirements:\s*complete|operational sheet complete/i)
      .first()
      .isVisible()
      .catch(() => false)
  ) {
    return;
  }

  // Espandi i cluster Scheda (campi restano nel DOM anche se chiusi).
  const clusters = page
    .locator("main button[aria-expanded]")
    .filter({ hasText: /OK|Missing|Waiting/i });
  const clusterCount = await clusters.count();
  for (let i = 0; i < clusterCount; i += 1) {
    const btn = clusters.nth(i);
    if ((await btn.getAttribute("aria-expanded")) === "false") {
      await btn.click();
    }
  }

  const access = page.locator(
    'input[name="siteAccess"][value="AZIENDA_TECNICI_ACCREDITATI"]',
  );
  if (await access.count()) await access.check();

  const hs = page.locator('input[name="hsDocs"][value="DOC_APPROVATA"]');
  if (await hs.count()) await hs.check();

  const elecNa = page.locator(
    'input[name="electrical"][value="NON_APPLICABILE"], input[name="electrical"][value="NESSUNA"]',
  );
  if (await elecNa.count()) {
    const box = elecNa.first();
    if (!(await box.isChecked().catch(() => false))) await box.check();
  }

  const civilNa = page.locator(
    'input[name="civil"][value="NON_APPLICABILE"], input[name="civil"][value="NESSUNA"]',
  );
  if (await civilNa.count()) {
    const box = civilNa.first();
    if (!(await box.isChecked().catch(() => false))) await box.check();
  }

  const other = page
    .locator("div.rounded-xl")
    .filter({ has: page.getByRole("button", { name: /Other works/i }) })
    .first();
  const otherNa = other.getByRole("checkbox", { name: /None \/ N\/A/i });
  if (!(await otherNa.isChecked().catch(() => false))) await otherNa.check();

  const delivery = page.locator(
    'input[name="delivery"][value="GIA_CONSEGNATO"], input[name="delivery"][value="GIA_EFFETTUATA"]',
  );
  if (await delivery.count()) await delivery.first().check();
  const unloading = page.locator('input[name="unloading"][value="CLIENTE"]');
  if (await unloading.count()) await unloading.check();

  const liftNa = page.locator(
    'input[name="liftResponsibility"][value="NON_RICHIESTO"], input[name="liftResponsibility"][value="NON_RICHIESTI"]',
  );
  if (await liftNa.count()) await liftNa.first().check();

  await page.getByRole("button", { name: /save operational sheet/i }).click();
  await expect(
    page.getByText(/Operational Sheet complete\. Check and Planning updated/i).first(),
  ).toBeVisible({ timeout: 20_000 });
}

/** @deprecated alias — usare completeSchedaOperativa */
export async function markAllReadinessReady(page: Page) {
  await completeSchedaOperativa(page);
}

export function tomorrowIso(): string {
  return daysFromNowIso(1);
}

export function daysFromNowIso(days: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export async function openSection(page: Page, name: RegExp | string) {
  const sectionNav = page.getByLabel(/project sections/i);
  if (await sectionNav.isVisible().catch(() => false)) {
    await sectionNav.getByRole("link", { name }).click();
    return;
  }
  await page.getByRole("link", { name }).first().click();
}
