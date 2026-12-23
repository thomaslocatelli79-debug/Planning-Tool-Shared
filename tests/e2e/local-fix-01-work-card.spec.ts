import { expect, test } from "@playwright/test";
import { loginReady } from "./helpers";

test.describe("LOCAL FIX 01 — Work Card CTA + mail cliente", () => {
  test("una sola CAMBIA PLANNING e una sola CONFERMA, anche in full view", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator("button[data-kind='ASSIGNMENT'][data-occupied='1']")
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    await chip.click();
    const card = page.getByTestId("work-card");
    await expect(card).toBeVisible({ timeout: 15000 });

    const mainCambia = card.locator(
      '[data-testid="cambia-planning-open"][data-target-type="MAIN_ASSIGNMENT"]',
    );
    await expect(mainCambia).toHaveCount(1);
    await expect(mainCambia).toHaveAttribute("data-compact", "1");
    await expect(card.getByTestId("planner-confirm-top")).toHaveCount(1);
    await expect(card.getByTestId("planner-confirm")).toHaveCount(0);
    await expect(card.getByText("Conferma pianificazione")).toHaveCount(0);
    await expect(
      card.getByRole("button", { name: "PREDISPONI MAIL CLIENTE" }),
    ).toBeVisible();

    await page.getByTestId("work-card-expand").click();
    await expect(card).toHaveAttribute("data-expanded", "1");
    await expect(mainCambia).toHaveCount(1);
    await expect(mainCambia).toHaveAttribute("data-compact", "1");
    await expect(card.getByTestId("planner-confirm-top")).toHaveCount(1);
    await expect(
      card.getByRole("button", { name: "PREDISPONI MAIL CLIENTE" }),
    ).toHaveCount(1);
    await expect(card.getByLabel("Progress")).toBeVisible();
  });

  test("Ritorno/Snag mantiene CAMBIA PLANNING INTERVENTO non compact", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const matrix = page.getByRole("region", {
      name: /Planning matrix/i,
    });
    const interventoChip = matrix
      .locator('button[data-kind="RETURN"], button[data-kind="SNAG"]')
      .first();
    if (!(await interventoChip.count())) return;
    await interventoChip.click();
    const card = page.getByTestId("work-card");
    await expect(card).toBeVisible({ timeout: 15000 });
    await expect(card.getByTestId("selected-intervention")).toBeVisible();
    const intervento = card.getByTestId("cambia-planning-open");
    await expect(intervento).toHaveCount(1);
    await expect(intervento).toHaveText(/CHANGE PLANNING — INTERVENTION/i);
    await expect(intervento).toHaveAttribute("data-compact", "0");
    await expect(
      card.locator(
        '[data-testid="cambia-planning-open"][data-target-type="MAIN_ASSIGNMENT"]',
      ),
    ).toHaveCount(0);
  });

  test("PREDISPONI MAIL mostra i modelli e segnala quelli non coerenti", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator("button[data-kind='ASSIGNMENT'][data-occupied='1']")
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    await chip.click();
    const card = page.getByTestId("work-card");
    await expect(card).toBeVisible({ timeout: 15000 });
    await card.getByTestId("customer-mail-open").click();
    const modal = page.getByTestId("customer-mail-modal");
    await expect(modal).toBeVisible();
    await expect(modal.getByText("storico / non corrente")).toHaveCount(0);
    await expect(
      modal
        .locator('[data-testid="customer-mail-empty"], [data-testid="customer-mail-subject"]')
        .first(),
    ).toBeVisible({ timeout: 10000 });
    const emptyVisible = await modal.getByTestId("customer-mail-empty").count();
    if (emptyVisible > 0) {
      await expect(modal.getByTestId("customer-mail-empty")).toHaveText(
        /No customer communication to prepare at this stage/,
      );
      await expect(modal.getByRole("radio")).toHaveCount(4);
      await expect(modal.getByTestId("customer-mail-subject")).toHaveCount(0);
    } else {
      const count = await modal.getByRole("radio").count();
      expect(count).toBe(4);
      await expect(modal.getByText("suggerita")).toBeVisible();
      await expect(modal.getByTestId("customer-mail-milestone-COMPLETION")).toBeVisible();
    }
  });

  test("PREDISPONI MAIL genera bozza non vuota in stato GENERATA", async ({
    page,
  }) => {
    await loginReady(page, "planner");
    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator("button[data-kind='ASSIGNMENT'][data-occupied='1']")
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    await chip.click();
    const card = page.getByTestId("work-card");
    await expect(card).toBeVisible({ timeout: 15000 });
    await card.getByTestId("customer-mail-open").click();
    const modal = page.getByTestId("customer-mail-modal");
    await expect(modal).toBeVisible();
    const emptyVisible = await modal.getByTestId("customer-mail-empty").count();
    if (emptyVisible > 0) return;
    const subject = modal.getByTestId("customer-mail-subject");
    const body = modal.getByTestId("customer-mail-body");
    await expect(subject).toBeVisible({ timeout: 10000 });
    await expect(subject).not.toHaveValue("");
    await expect(body).not.toHaveValue("");
    const contrast = await Promise.all(
      [subject, body].map((locator) =>
        locator.evaluate((el) => {
          const color = getComputedStyle(el).color;
          const rgb = color.match(
            /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/,
          );
          if (rgb) {
            return {
              color,
              rgbSum: Number(rgb[1]) + Number(rgb[2]) + Number(rgb[3]),
            };
          }
          const lab = color.match(/lab\(\s*([0-9.]+)/i);
          if (lab) {
            return { color, rgbSum: Number(lab[1]) * 7.65 };
          }
          return { color, rgbSum: 999 };
        }),
      ),
    );
    for (const row of contrast) {
      expect(
        row.rgbSum,
        `testo illegibile su bianco: ${row.color}`,
      ).toBeLessThan(500);
    }
    const status = modal.getByTestId("customer-mail-status");
    await expect(status).toHaveAttribute("data-status", "GENERATA");
    await expect(status).toHaveText(/Status: Generated — not sent/);
    await expect(status).not.toHaveText(/COPIATA/);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await expect(modal.getByTestId("customer-mail-copy-subject")).toBeEnabled({
      timeout: 5000,
    });
    await modal.getByTestId("customer-mail-copy-subject").click();
    await expect(status).toHaveAttribute("data-status", "COPIATA");
  });

  test("Installer non vede PREDISPONI MAIL CLIENTE", async ({ page }) => {
    await loginReady(page, "installer");
    await page.goto("/planning");
    const installerChip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator('button[aria-label*=":"]')
      .first();
    await expect(installerChip).toBeVisible({ timeout: 15000 });
    await installerChip.click();
    const card = page.getByTestId("work-card");
    await expect(card).toBeVisible({ timeout: 15000 });
    await expect(card.getByTestId("customer-mail-open")).toHaveCount(0);
    await expect(card.getByTestId("customer-mail-prompt")).toHaveCount(0);
    await page.goto("/personalizzazione");
    await expect(page).toHaveURL(/\/(403|planning|dashboard)/);
  });
});

test.describe("LOCAL FIX 01-F — Master Mail e sezioni commessa", () => {
  test("PERSONALIZZA contiene SCHEDA MASTER MAIL e l'Admin la apre", async ({
    page,
  }) => {
    await loginReady(page, "admin");
    await page.goto("/personalizzazione");
    const scheda = page.getByTestId("scheda-master-mail");
    await expect(scheda).toBeVisible({ timeout: 15000 });
    await expect(scheda.getByText("Master Mail sheet")).toBeVisible();
    await expect(
      scheda.getByRole("heading", { name: "Preplanning" }),
    ).toBeVisible();
    await expect(
      scheda.getByRole("heading", { name: "Installation planned" }),
    ).toBeVisible();
    await expect(
      page.getByTestId("master-mail-preview-INSTALLATION_PLANNED"),
    ).toBeVisible();
    await page.getByTestId("master-mail-preview-INSTALLATION_PLANNED").click();
    const preview = page.getByTestId(
      "master-mail-preview-panel-INSTALLATION_PLANNED",
    );
    await expect(preview).toBeVisible();
    await expect(preview.getByText("SAMPLE PREVIEW")).toBeVisible();
    await expect(preview.getByText("EDITABLE MASTER TEXT")).toBeVisible();
    await expect(
      preview.getByText("CONTENT GENERATED AUTOMATICALLY FROM THE PROJECT"),
    ).toBeVisible();
  });

  test("Admin salva un Master, la mail lo riflette, RIPRISTINA DEFAULT funziona", async ({
    page,
  }) => {
    await loginReady(page, "admin");
    await page.goto("/personalizzazione");
    const intro = page.locator("#tpl-intro-INSTALLATION_PLANNED");
    await expect(intro).toBeVisible({ timeout: 15000 });
    const current = await intro.inputValue();
    await intro.fill(`${current}\nINTRO-01F-TEST`);
    await page.getByTestId("master-mail-save-INSTALLATION_PLANNED").click();
    await expect(page.getByText("Master template saved.")).toBeVisible({
      timeout: 15000,
    });

    await page.goto("/planning");
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator("button[data-kind='ASSIGNMENT'][data-occupied='1']")
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    await chip.click();
    const card = page.getByTestId("work-card");
    await expect(card).toBeVisible({ timeout: 15000 });
    await expect(card.getByTestId("cambia-planning-open")).toHaveAttribute(
      "data-compact",
      "1",
    );
    await card.getByTestId("customer-mail-open").click();
    const modal = page.getByTestId("customer-mail-modal");
    await expect(modal).toBeVisible();
    const body = modal.getByTestId("customer-mail-body");
    await expect(body).toBeVisible({ timeout: 10000 });
    await expect(body).toHaveValue(/INTRO-01F-TEST/);
    await expect(body).toHaveValue(
      /PREDISPOSIZIONI A VOSTRO CARICO NECESSARIE PER L'INSTALLAZIONE/,
    );
    await expect(body).toHaveValue(/ULTERIORI ATTIVITÀ A VOSTRO CARICO/);
    await expect(body).toHaveValue(/ATTIVITÀ GESTITE DA/);
    await expect(body).not.toHaveValue(/Opere extra fittizie/);
    await expect(body).not.toHaveValue(/CHECK BEFORE SENDING/);
    await expect(modal.getByTestId("customer-mail-warnings")).toBeVisible();
    await expect(modal.getByTestId("customer-mail-warnings")).toHaveText(
      /CHECK BEFORE SENDING/,
    );
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await expect(modal.getByTestId("customer-mail-copy-body")).toBeEnabled({
      timeout: 5000,
    });
    await modal.getByTestId("customer-mail-copy-body").click();
    const copiedBody = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiedBody).not.toMatch(/CHECK BEFORE SENDING/);
    await modal.getByTestId("customer-mail-copy-all").click();
    const copiedAll = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiedAll).not.toMatch(/CHECK BEFORE SENDING/);
    await modal.getByTestId("customer-mail-close").click();

    await page.goto("/personalizzazione");
    await page.getByTestId("master-mail-reset-INSTALLATION_PLANNED").click();
    await expect(
      page.getByText("Master template restored to the default."),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.locator("#tpl-intro-INSTALLATION_PLANNED")).not.toHaveValue(
      /INTRO-01F-TEST/,
    );

    await page.goto("/planning");
    const chip2 = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator("button[data-kind='ASSIGNMENT'][data-occupied='1']")
      .first();
    await chip2.click();
    await page.getByTestId("work-card").getByTestId("customer-mail-open").click();
    await expect(page.getByTestId("customer-mail-body")).not.toHaveValue(
      /INTRO-01F-TEST/,
    );
  });

  test("Viewer non accede a PERSONALIZZA / Scheda Master Mail", async ({
    page,
  }) => {
    await loginReady(page, "viewer");
    await page.goto("/personalizzazione");
    await expect(page).toHaveURL(/\/(403|planning|dashboard)/);
  });
});
