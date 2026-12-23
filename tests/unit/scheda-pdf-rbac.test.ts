import { describe, expect, it } from "vitest";
import {
  buildSchedaPdfFilename,
  installerCannotSeeInternalFields,
  sanitizeSchedaPdfFilenamePart,
  schedaPdfAllowsInternalNotes,
} from "@/lib/domain/scheda-pdf";

describe("scheda PDF RBAC / filename", () => {
  it("sanitizza codice progetto pericoloso", () => {
    expect(sanitizeSchedaPdfFilenamePart("../../etc/passwd")).toBe("etc_passwd");
    expect(sanitizeSchedaPdfFilenamePart("COM/2026<>:\"|?*")).toBe("COM_2026");
    expect(sanitizeSchedaPdfFilenamePart("")).toBe("COMMESSA");
  });

  it("costruisce filename SchedaOperativa_<code>_<date>.pdf", () => {
    const name = buildSchedaPdfFilename("COM-100", new Date("2026-08-11T12:00:00"));
    expect(name).toMatch(/^SchedaOperativa_COM-100_2026-08-11\.pdf$/);
  });

  it("Installatore non vede campi interni azienda", () => {
    expect(installerCannotSeeInternalFields("INSTALLATORE")).toBe(true);
    expect(installerCannotSeeInternalFields("INSTALLATORE_ADMIN")).toBe(true);
    expect(installerCannotSeeInternalFields("INSTALLATORE_USER")).toBe(true);
    expect(installerCannotSeeInternalFields("PLANNER")).toBe(false);
    expect(installerCannotSeeInternalFields("ADMIN")).toBe(false);
    expect(schedaPdfAllowsInternalNotes("INSTALLATORE")).toBe(false);
    expect(schedaPdfAllowsInternalNotes("PLANNER")).toBe(true);
  });
});
