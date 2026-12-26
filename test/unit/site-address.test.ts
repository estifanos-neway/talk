import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { formerOrigins, onFormerAddress } from "@/lib/site-address";

const OLD = "talk.estifanos.dev";
const at = (host: string) => new Headers({ host });
const open = (host: string, path: string, init: { cookie?: string; method?: string; rsc?: boolean } = {}) =>
  proxy(new NextRequest(`https://${host}${path}`, { method: init.method, headers: { host, ...(init.cookie ? { cookie: init.cookie } : {}), ...(init.rsc ? { rsc: "1" } : {}) } }));
const SESSION = "__Secure-better-auth.session_token=abc";
const PHONE = "talk_device=0123456789abcdefghij";

beforeEach(() => void vi.stubEnv("TALK_ALLOW_OPEN", ""));
afterEach(() => void vi.unstubAllEnvs());

describe("before a move", () => {
  it("treats no address as former, so nothing changes", () => {
    vi.stubEnv("BETTER_AUTH_URL", `https://${OLD}`);
    expect(formerOrigins()).toEqual([]);
    expect(open(OLD, "/pricing").headers.get("location")).toBeNull();
    expect(open(OLD, "/path", { cookie: `${SESSION}; ${PHONE}` }).headers.get("location")).toBeNull();
    vi.stubEnv("BETTER_AUTH_URL", "");
    expect(formerOrigins()).toEqual([]);
  });
});

describe("a copy on this machine", () => {
  it("never sends anyone to the live site, not even a phone app without a session", () => {
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3200");
    expect(formerOrigins()).toEqual([]);
    expect(open("localhost:3200", "/", { cookie: PHONE }).headers.get("location")).not.toContain(OLD);
  });
});

describe("after a move", () => {
  beforeEach(() => void vi.stubEnv("BETTER_AUTH_URL", "https://talk.example"));

  it("keeps the live site and staging apart", () => {
    expect(formerOrigins()).toEqual([`https://${OLD}`]);
    expect(onFormerAddress(at(`staging.${OLD}`))).toBe(false);
    vi.stubEnv("BETTER_AUTH_URL", "https://staging.talk.example");
    expect(formerOrigins()).toEqual([`https://staging.${OLD}`]);
    expect(onFormerAddress(at(OLD))).toBe(false);
  });

  it("sends a visitor to the same page for good, with the post's label", () => {
    const r = open(OLD, "/guides/stop-saying-um?utm_source=tiktok");
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe("https://talk.example/guides/stop-saying-um?utm_source=tiktok");
  });

  it("takes someone's session along, and never lets a browser keep that redirect", () => {
    const r = open(OLD, "/path?welcome=1", { cookie: SESSION });
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe(`https://${OLD}/api/moved?to=%2Fpath%3Fwelcome%3D1`);
    expect(open(OLD, "/path", { cookie: SESSION, rsc: true }).headers.get("location")).toBe("https://talk.example/path");
  });

  it("leaves forms on a page that was still open, and installed phone apps, where they are", () => {
    expect(open(OLD, "/pricing", { method: "POST" }).headers.get("location")).toBeNull();
    expect(open(OLD, "/path", { cookie: `${SESSION}; ${PHONE}` }).headers.get("location")).toBeNull();
  });

  it("fetches the sign-in of an updated phone app once", () => {
    const r = open("talk.example", "/", { cookie: PHONE });
    expect(r.headers.get("location")).toBe(`https://${OLD}/api/moved?to=%2F`);
    expect(r.headers.get("set-cookie")).toMatch(/^talk_moved=1/);
    expect(open("talk.example", "/", { cookie: `${PHONE}; talk_moved=1` }).headers.get("location")).toBe("https://talk.example/welcome");
    expect(open("talk.example", "/", {}).headers.get("location")).toBe("https://talk.example/welcome");
  });
});
