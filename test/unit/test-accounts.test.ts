import { describe, expect, it } from "vitest";
import { isTestEmail } from "@/lib/accounts/test-accounts";

describe("isTestEmail", () => {
  it("knows the test domains", () => {
    expect(isTestEmail("delivered+tal19-a@resend.dev")).toBe(true);
    expect(isTestEmail("nightly-abc@x7k2.resend.app")).toBe(true);
    expect(isTestEmail("Someone@Example.com")).toBe(true);
    expect(isTestEmail("load-7@talk.test")).toBe(true);
  });
  it("leaves real addresses alone", () => {
    expect(isTestEmail("someone@gmail.com")).toBe(false);
    expect(isTestEmail("someone@notexample.com")).toBe(false);
    expect(isTestEmail("someone@test.com")).toBe(false);
    expect(isTestEmail("")).toBe(false);
    expect(isTestEmail(null)).toBe(false);
  });
});
