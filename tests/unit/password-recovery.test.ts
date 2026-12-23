import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  checkPasswordStrength,
  generateTemporaryPassword,
  hashPassword,
  verifyPassword,
} from "@/lib/auth/password";
import { can } from "@/lib/domain/permissions";
import { GENERIC_RESET_MESSAGE } from "@/lib/services/password-reset";
import { isOutboundEmailAvailable } from "@/lib/services/password-recovery-notifier";
import { parseTempPasswordMessage } from "@/lib/auth/temp-password-message";

describe("password recovery — crypto e policy", () => {
  it("genera password temporanea sicura della lunghezza richiesta", () => {
    const pwd = generateTemporaryPassword(14);
    expect(pwd.length).toBe(14);
    expect(checkPasswordStrength(pwd).ok).toBe(true);
    expect(/[A-Z]/.test(pwd)).toBe(true);
    expect(/[a-z]/.test(pwd)).toBe(true);
    expect(/[0-9]/.test(pwd)).toBe(true);
  });

  it("hasha e verifica senza plaintext riusabile", async () => {
    const plain = generateTemporaryPassword(12);
    const hash = await hashPassword(plain);
    expect(hash).not.toContain(plain);
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword(plain, hash)).toBe(true);
    expect(await verifyPassword(`${plain}x`, hash)).toBe(false);
  });

  it("rifiuta password sotto policy", () => {
    expect(checkPasswordStrength("corta").ok).toBe(false);
    expect(
      checkPasswordStrength("tuttominuscole1", {
        minLength: 10,
        requireUpper: true,
        requireLower: true,
        requireNumber: true,
        requireSpecial: false,
      }).ok,
    ).toBe(false);
  });
});

describe("password recovery — anti-enumerazione e privilegi", () => {
  it("messaggio forgot-password generico (anti-enumerazione)", () => {
    expect(GENERIC_RESET_MESSAGE).toMatch(/request/i);
    expect(GENERIC_RESET_MESSAGE).toMatch(/administrator/i);
  });

  it("SMTP outbound non disponibile senza SMTP_*", async () => {
    expect(await isOutboundEmailAvailable()).toBe(false);
  });

  it("OPERATIONS_MANAGER non gestisce utenti/password", () => {
    expect(can("OPERATIONS_MANAGER", "utenti.gestisci")).toBe(false);
    expect(can("INSTALLATORE", "utenti.gestisci")).toBe(false);
    expect(can("INSTALLATORE_ADMIN", "utenti.gestisci")).toBe(false);
    expect(can("ADMIN", "utenti.gestisci")).toBe(true);
  });

  it("parse TEMP_PASSWORD message per UI Admin", () => {
    const parsed = parseTempPasswordMessage("TEMP_PASSWORD::Abcd1234!xyz::Mario Rossi");
    expect(parsed).toEqual({
      password: "Abcd1234!xyz",
      userLabel: "Mario Rossi",
    });
    expect(parseTempPasswordMessage("ok")).toBeNull();
  });
});

describe("password recovery — emergency script", () => {
  it("launcher e script locali esistono", () => {
    const root = process.cwd();
    expect(existsSync(path.join(root, "scripts", "reset-admin-password.cmd"))).toBe(
      true,
    );
    expect(existsSync(path.join(root, "scripts", "reset-admin-password.ts"))).toBe(
      true,
    );
  });
});
