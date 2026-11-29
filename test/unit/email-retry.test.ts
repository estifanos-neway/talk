import { afterEach, describe, expect, it, vi } from "vitest";
import { retryDelayMs, sendEmail } from "@/lib/accounts/email";

describe("sending email through Resend", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.RESEND_API_KEY;
  });

  it("waits and tries again when Resend says too many requests", async () => {
    process.env.RESEND_API_KEY = "re_test";
    const replies = [429, 429, 200];
    const fetchMock = vi.fn(async () => new Response("{}", { status: replies.shift()!, headers: { "retry-after": "0" } }));
    vi.stubGlobal("fetch", fetchMock);
    await sendEmail({ to: "a@example.test", subject: "Check your email", text: "Hi" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("gives up on a refusal that won't change", async () => {
    process.env.RESEND_API_KEY = "re_test";
    const fetchMock = vi.fn(async () => new Response("{}", { status: 422 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(sendEmail({ to: "a@example.test", subject: "x", text: "y" })).rejects.toThrow(/could not be sent/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("follows Retry-After, within reason", () => {
    expect(retryDelayMs("2", 0)).toBeGreaterThanOrEqual(2000);
    expect(retryDelayMs("2", 0)).toBeLessThan(2300);
    expect(retryDelayMs("600", 0)).toBeLessThan(10_300);
    expect(retryDelayMs(null, 0)).toBeLessThan(800);
    expect(retryDelayMs(null, 10)).toBeLessThan(8_300);
  });
});
