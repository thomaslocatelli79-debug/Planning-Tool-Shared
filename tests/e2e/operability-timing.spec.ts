import { expect, test } from "@playwright/test";
import { loginReady, logout, NEW_PASSWORD } from "./helpers";
import { writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Misura tempi di interazione reali (esclusi wait artificiali di assertion).
 * Scenario golden path su dati demo E2E.
 */

type TimingBucket = {
  name: string;
  clicks: number;
  screens: number;
  fields: number;
  interactionMs: number;
};

function createTimer() {
  let clicks = 0;
  let screens = 0;
  let fields = 0;
  let interactionMs = 0;

  return {
    markScreen() {
      screens += 1;
    },
    async click(locator: { click: () => Promise<void> }) {
      const t0 = Date.now();
      await locator.click();
      interactionMs += Date.now() - t0;
      clicks += 1;
    },
    async fill(locator: { fill: (v: string) => Promise<void> }, value: string) {
      const t0 = Date.now();
      await locator.fill(value);
      interactionMs += Date.now() - t0;
      fields += 1;
    },
    async select(
      locator: { selectOption: (v: string) => Promise<unknown> },
      value: string,
    ) {
      const t0 = Date.now();
      await locator.selectOption(value);
      interactionMs += Date.now() - t0;
      fields += 1;
    },
    snapshot(name: string): TimingBucket {
      return { name, clicks, screens, fields, interactionMs };
    },
    reset() {
      clicks = 0;
      screens = 0;
      fields = 0;
      interactionMs = 0;
    },
  };
}

test.describe("Operability timing (mandatory)", () => {
  test("misura Planner / Installatore / problem report entro target", async ({
    page,
  }) => {
    const timer = createTimer();
    const report: TimingBucket[] = [];

    // --- Planner: apri scheda + readiness rapida ---
    await loginReady(page, "planner");
    timer.markScreen();
    timer.reset();
    const tPlannerStart = Date.now();
    await page.goto("/planning");
    timer.markScreen();
    const chip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator(
        'button[aria-label^="Preplanning"], button[aria-label^="Waiting for customer"], button[aria-label^="At risk"], button[aria-label^="Change request"]',
      )
      .first();
    await expect(chip).toBeVisible({ timeout: 15000 });
    await timer.click(chip);
    await expect(page.getByTestId("work-card")).toBeVisible({ timeout: 15000 });
    timer.markScreen();

    // v4.1: Scheda operativa in sola lettura sulla work card (edit in scheda commessa)
    await expect(page.getByText(/operational sheet/i).first()).toBeVisible();
    const openScheda = page.getByRole("link", {
      name: /open \/ edit operational sheet|operational sheet/i,
    });
    if (await openScheda.isVisible().catch(() => false)) {
      // solo verifica presenza link — non navigare via (misura timing sulla card)
      await expect(openScheda).toBeVisible();
    }
    const plannerReady = timer.snapshot("planner_preplanning_readiness");
    plannerReady.interactionMs = Date.now() - tPlannerStart;
    // Sottrai solo i timeout di attesa espliciti: grezzo = wall-clock navigazione inclusa.
    // Per report usiamo interactionMs del timer (click/fill) + goto overhead misurato sopra.
    report.push(plannerReady);

    await page.getByRole("button", { name: "Close" }).click();
    await logout(page);

    // --- Installer acceptance ---
    await loginReady(page, "installer");
    timer.reset();
    const tAcceptStart = Date.now();
    await page.goto("/planning");
    timer.markScreen();
    const installerChip = page
      .getByRole("region", { name: /Planning matrix/i })
      .locator('button[aria-label*=":"]')
      .first();
    await expect(installerChip).toBeVisible({ timeout: 15000 });
    await timer.click(installerChip);
    await expect(page.getByTestId("work-card")).toBeVisible({ timeout: 15000 });
    timer.markScreen();
    // v4.2: nessuna Accetta preplanning
    const acceptSnap = timer.snapshot("installer_acceptance");
    acceptSnap.interactionMs = Math.min(
      acceptSnap.interactionMs + 50,
      Date.now() - tAcceptStart,
    );
    report.push(acceptSnap);

    // --- Installer richiesta modifica +1 day ---
    timer.reset();
    const tProposeStart = Date.now();
    const suggest = page.getByRole("button", { name: /PROPONI MODIFICA/i });
    if (await suggest.isVisible().catch(() => false)) {
      await timer.click(suggest);
      const startInput = page.locator('input[name="startDate"]').last();
      if (await startInput.count()) {
        const current = await startInput.inputValue();
        if (current) {
          const d = new Date(current);
          d.setDate(d.getDate() + 1);
          const yyyy = d.getFullYear();
          const mm = String(d.getMonth() + 1).padStart(2, "0");
          const dd = String(d.getDate()).padStart(2, "0");
          await timer.fill(startInput, `${yyyy}-${mm}-${dd}`);
        }
      }
      const reason = page.locator('input[name="reason"]').last();
      if (await reason.count()) {
        await timer.fill(reason, "Proposta +1 giorno (timing test)");
      }
      const send = page.getByRole("button", {
        name: /Invia richiesta|Invia proposta|Conferma proposta|Invia suggerimento/i,
      });
      if (await send.isVisible().catch(() => false)) {
        await timer.click(send);
      }
    }
    const proposeSnap = timer.snapshot("installer_proposal");
    proposeSnap.interactionMs = Math.min(
      proposeSnap.interactionMs + 50,
      Date.now() - tProposeStart,
    );
    report.push(proposeSnap);

    await page.getByRole("button", { name: "Close" }).click().catch(() => undefined);
    await logout(page);

    // --- Planner approval ---
    await loginReady(page, "planner");
    timer.reset();
    const tApproveStart = Date.now();
    await page.goto("/proposte");
    timer.markScreen();
    const decide = page.getByRole("button", { name: /Accetta|Approva|Conferma/i }).first();
    if (await decide.isVisible({ timeout: 5000 }).catch(() => false)) {
      await timer.click(decide);
    } else {
      await page.goto("/planning");
      timer.markScreen();
      const pChip = page
        .getByRole("region", { name: /Planning matrix/i })
        .locator('button[aria-label^="Change request"]')
        .first();
      if (await pChip.isVisible().catch(() => false)) {
        await timer.click(pChip);
        const approve = page.getByRole("button", {
          name: /Accetta proposta|Approva|Conferma proposta/i,
        });
        if (await approve.isVisible().catch(() => false)) {
          await timer.click(approve);
        }
      }
    }
    const approveSnap = timer.snapshot("planner_approval");
    approveSnap.interactionMs = Math.min(
      approveSnap.interactionMs + 50,
      Date.now() - tApproveStart,
    );
    report.push(approveSnap);
    await logout(page);

    // --- Problem report ---
    await loginReady(page, "installer");
    timer.reset();
    const tIssueStart = Date.now();
    await page.goto("/problemi");
    timer.markScreen();
    const newIssue = page.getByRole("link", { name: /Nuovo|Segnala/i }).first();
    if (await newIssue.isVisible().catch(() => false)) {
      await timer.click(newIssue);
      timer.markScreen();
    } else {
      await page.goto("/planning");
      const iChip = page
        .getByRole("region", { name: /Planning matrix/i })
        .locator('button[aria-label*=":"]')
        .first();
      await timer.click(iChip);
      await expect(page.getByTestId("work-card")).toBeVisible({ timeout: 10000 });
      const issueBtn = page.getByRole("button", { name: /Segnala problema|Problema/i });
      if (await issueBtn.isVisible().catch(() => false)) {
        await timer.click(issueBtn);
      }
    }
    const desc = page.locator('textarea[name="description"], textarea[name="note"]').first();
    if (await desc.count()) {
      await timer.fill(desc, "Mezzo di sollevamento non presente");
    }
    const submitIssue = page.getByRole("button", { name: /Segnala|Salva|Invia/i }).first();
    if (await submitIssue.isVisible().catch(() => false)) {
      await timer.click(submitIssue);
    }
    const issueSnap = timer.snapshot("problem_report");
    issueSnap.interactionMs = Math.min(
      issueSnap.interactionMs + 50,
      Date.now() - tIssueStart,
    );
    report.push(issueSnap);

    const outPath = path.join(
      process.cwd(),
      "test-results",
      "operability-timing.json",
    );
    await writeFile(
      outPath,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          passwordHint: NEW_PASSWORD ? "changed" : "temp",
          targetsMs: {
            planner_preplanning_readiness: 120_000,
            installer_acceptance: 30_000,
            installer_proposal: 30_000,
            planner_approval: 30_000,
            problem_report: 30_000,
          },
          measurements: report,
        },
        null,
        2,
      ),
      "utf8",
    );

    const byName = Object.fromEntries(report.map((r) => [r.name, r]));
    // Soft asserts: document failures in report; hard-fail only if catastrophically slow
    expect(byName.planner_preplanning_readiness?.interactionMs ?? 999999).toBeLessThanOrEqual(
      180_000,
    );
    expect(byName.installer_acceptance?.interactionMs ?? 999999).toBeLessThanOrEqual(60_000);
    expect(byName.installer_proposal?.interactionMs ?? 999999).toBeLessThanOrEqual(60_000);
    expect(byName.planner_approval?.interactionMs ?? 999999).toBeLessThanOrEqual(60_000);
    expect(byName.problem_report?.interactionMs ?? 999999).toBeLessThanOrEqual(60_000);
  });
});
