import { describe, expect, it } from "vitest";
import {
  CUSTOMER_COMMUNICATION_LABELS,
  isCustomerAccepted,
} from "@/lib/domain/customer-communication";

describe("comunicazione cliente", () => {
  it("ACCETTATO attiva lo step Cliente", () => {
    expect(isCustomerAccepted("ACCETTATO")).toBe(true);
    expect(isCustomerAccepted("NON_CONTATTATO")).toBe(false);
    expect(isCustomerAccepted("IN_ATTESA_CONFERMA")).toBe(false);
    expect(CUSTOMER_COMMUNICATION_LABELS.ACCETTATO).toBe("Customer accepted");
  });
});
