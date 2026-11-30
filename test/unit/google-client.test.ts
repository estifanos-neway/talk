import { describe, expect, it } from "vitest";
import { googleClientIdLooksRight } from "@/lib/accounts/config";

describe("googleClientIdLooksRight", () => {
  const secret = "GOCSPX-abcdefghijklmnopqrstuvwxyz12";
  it("accepts a real-looking client ID", () => {
    expect(googleClientIdLooksRight("123456789012-abc123def456ghi789.apps.googleusercontent.com", secret)).toBe(true);
  });
  it("refuses a client secret saved as the ID", () => {
    expect(googleClientIdLooksRight(secret, secret)).toBe(false);
    expect(googleClientIdLooksRight("GOCSPX-other", secret)).toBe(false);
  });
  it("refuses missing values, quotes and spaces", () => {
    expect(googleClientIdLooksRight(undefined, secret)).toBe(false);
    expect(googleClientIdLooksRight("123-abc.apps.googleusercontent.com", undefined)).toBe(false);
    expect(googleClientIdLooksRight('"123-abc.apps.googleusercontent.com"', secret)).toBe(false);
    expect(googleClientIdLooksRight("123-abc.apps.googleusercontent.com ", secret)).toBe(false);
  });
});
