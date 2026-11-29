import { afterEach, describe, expect, it, vi } from "vitest";
import { checkPassword, createAdminToken, isLockedOut, isSignedIn, noteFailure, notSetUp, safeNext } from "../src/lib/auth";
import { readEnvFile, siteSettings } from "../src/lib/dash/index";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));

afterEach(() => vi.unstubAllEnvs());

describe("admin sign-in", () => {
  it("locks everything when no password is set", () => {
    vi.stubEnv("TALK_ADMIN_PASSWORD", "");
    vi.stubEnv("ADMIN_ALLOW_OPEN", "");
    expect(notSetUp()).toBe(true);
    expect(isSignedIn(createAdminToken())).toBe(false);
    expect(checkPassword("")).toBe(false);
  });

  it("accepts its own cookie until it expires, and nothing else", () => {
    vi.stubEnv("TALK_ADMIN_PASSWORD", "correct horse");
    const now = Date.now();
    const token = createAdminToken(now);
    expect(isSignedIn(token, now)).toBe(true);
    expect(isSignedIn(token, now + 13 * 3_600_000)).toBe(false);
    expect(isSignedIn(`${now + 1e9}.forged`, now)).toBe(false);
    expect(isSignedIn(undefined, now)).toBe(false);
    // A new password signs everyone out.
    vi.stubEnv("TALK_ADMIN_PASSWORD", "another");
    expect(isSignedIn(token, now)).toBe(false);
  });

  it("checks the password and slows down guessing", () => {
    vi.stubEnv("TALK_ADMIN_PASSWORD", "correct horse");
    expect(checkPassword("correct horse")).toBe(true);
    expect(checkPassword("correct")).toBe(false);
    for (let i = 0; i < 5; i++) noteFailure("1.2.3.4", 1000);
    expect(isLockedOut("1.2.3.4", 2000)).toBe(true);
    expect(isLockedOut("1.2.3.4", 1000 + 16 * 60_000)).toBe(false);
    expect(isLockedOut("5.6.7.8", 2000)).toBe(false);
  });

  it("only redirects within the dashboard", () => {
    expect(safeNext("/people?x=1")).toBe("/people?x=1");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });
});

describe("site settings", () => {
  it("reports presence, never key values", () => {
    const env = readEnvFile(`# comment\nOPENAI_API_KEY="sk-secret"\nexport AZURE_SPEECH_REGION=eastus\nBETTER_AUTH_SECRET=\n`);
    const s = siteSettings(env);
    expect(JSON.stringify(s)).not.toContain("sk-secret");
    expect(s.find((x) => x.name === "OpenAI key")).toMatchObject({ value: "set", ok: true });
    expect(s.find((x) => x.name === "Azure region")?.value).toBe("eastus");
    expect(s.find((x) => x.name === "Sign-in secret")).toMatchObject({ value: "missing", ok: false });
  });
});
