import { describe, expect, it } from "vitest";
import { ZodError, z } from "zod";
import { toActionResult } from "@/lib/errors";
import { requiredChoice } from "@/lib/validation/schemas";

describe("messaggi Zod verso utente", () => {
  it("requiredChoice non espone Invalid input inglese su undefined", () => {
    const result = requiredChoice("Site access").safeParse(undefined);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(/Site access/i);
      expect(result.error.issues[0]?.message).not.toMatch(/Invalid input/i);
    }
  });

  it("toActionResult traduce invalid_type Zod inglese", () => {
    try {
      z.object({ siteAccess: z.string() }).parse({});
    } catch (error) {
      const action = toActionResult(error);
      expect(action.ok).toBe(false);
      if (!action.ok) {
        expect(action.message).not.toMatch(/Invalid input/i);
        expect(action.message).not.toMatch(/undefined/i);
        expect(action.message).toMatch(/Site access/i);
      }
    }
  });

  it("toActionResult conserva messaggi italiani custom", () => {
    const err = new ZodError([
      {
        code: "custom",
        path: ["hsDocs"],
        message: "Documentazione sicurezza e' obbligatoria.",
      },
    ]);
    const action = toActionResult(err);
    expect(action.ok).toBe(false);
    if (!action.ok) {
      expect(action.message).toMatch(/Documentazione sicurezza/i);
    }
  });

  it("toActionResult traduce Too small / Invalid option", () => {
    const tooSmall = toActionResult(
      new ZodError([
        {
          code: "custom",
          path: ["civil"],
          message: "Too small: expected array to have >=1 items",
        },
      ]),
    );
    expect(tooSmall.ok).toBe(false);
    if (!tooSmall.ok) {
      expect(tooSmall.message).not.toMatch(/Too small/i);
    }

    const invalidOpt = toActionResult(
      new ZodError([
        {
          code: "custom",
          path: ["siteAccess"],
          message: "Invalid option: expected one of ...",
        },
      ]),
    );
    expect(invalidOpt.ok).toBe(false);
    if (!invalidOpt.ok) {
      expect(invalidOpt.message).not.toMatch(/Invalid option/i);
    }
  });
});
