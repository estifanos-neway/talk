import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "../../src/proxy";
import { encodeSource, sourceFromCookies, sourceFromQuery } from "../../src/lib/signup-source";

const q = (s: string) => sourceFromQuery(new URLSearchParams(s));

describe("labelled links", () => {
  it("reads utm labels and the short ref, cleaned", () => {
    expect(q("utm_source=TikTok&utm_medium=social&utm_campaign=Launch Week&utm_content=video-12")).toEqual({ source: "tiktok", medium: "social", campaign: "launch-week", content: "video-12" });
    expect(q("ref=reddit")).toEqual({ source: "reddit", medium: null, campaign: null, content: null });
    expect(q("utm_source=<script>")?.source).toBe("script");
    expect(q(`ref=${"a".repeat(500)}`)?.source).toHaveLength(60);
    expect(q("utm_campaign=x")).toBeNull();
    expect(q("ref=%20")).toBeNull();
  });

  it("survives the cookie, and a broken cookie is no label", () => {
    const s = q("utm_source=x&utm_content=post-1")!;
    expect(sourceFromCookies(`a=1; talk_from=${encodeURIComponent(encodeSource(s))}; b=2`)).toEqual(s);
    expect(sourceFromCookies("talk_from=%E0%A4%A")).toBeNull();
    expect(sourceFromCookies("not_talk_from=utm_source%3Dx")).toBeNull();
    expect(sourceFromCookies(null)).toBeNull();
  });
});

describe("the proxy", () => {
  const open = (url: string, cookie = "") => proxy(new NextRequest(`https://talk.example.test${url}`, { headers: cookie ? { cookie } : {} }));

  it("remembers the label while sending a new visitor to the first screen", () => {
    const r = open("/?utm_source=tiktok&utm_content=video-1");
    expect(r.headers.get("location")).toBe("https://talk.example.test/welcome");
    expect(sourceFromCookies(r.headers.get("set-cookie"))).toMatchObject({ source: "tiktok", content: "video-1" });
    expect(r.headers.get("set-cookie")).toMatch(/HttpOnly/i);
  });

  it("opens public pages as before, with the label remembered", () => {
    const r = open("/pricing?ref=youtube");
    expect(r.headers.get("location")).toBeNull();
    expect(sourceFromCookies(r.headers.get("set-cookie"))?.source).toBe("youtube");
  });

  it("keeps the first label, and leaves unlabelled links and signed-in people alone", () => {
    expect(open("/?ref=second", "talk_from=utm_source%3Dfirst").headers.get("set-cookie")).toBeNull();
    expect(open("/").headers.get("set-cookie")).toBeNull();
    expect(open("/?ref=x", "better-auth.session_token=abc").headers.get("set-cookie")).toBeNull();
  });
});
