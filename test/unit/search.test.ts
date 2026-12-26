import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { GUIDES } from "@/lib/guides";
import { SITE_URL } from "@/lib/legal/site";
import { SEARCH_PAGES } from "@/lib/public-pages";
import { NextRequest } from "next/server";
import { config, proxy } from "@/proxy";

const strings = (v: unknown): string[] => (typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(strings) : []);
const read = (f: string) => fs.readFileSync(path.resolve(__dirname, "../..", f), "utf8");

describe("search", () => {
  it("lists every searchable page once, on the site's own address", () => {
    const urls = sitemap().map((p) => p.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const url of urls) expect(url.startsWith(`${SITE_URL}/`)).toBe(true);
    expect(robots().sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });

  it("lets a visitor without a session open each of them, and the sitemap", () => {
    const sentAway = (p: string) => new RegExp(`^${config.matcher[0]}$`).test(p) && proxy(new NextRequest(`https://talk.example.test${p}`)).headers.has("location");
    expect(sentAway("/progress")).toBe(true);
    for (const p of [...SEARCH_PAGES.map((s) => s.path), "/sitemap.xml", "/robots.txt"]) expect(sentAway(p), p).toBe(false);
  });

  it("is not switched off by the live site's web server, while staging and admin stay hidden", () => {
    expect(read("infra/caddy/talk.caddy")).not.toMatch(/^\s*X-Robots-Tag/m);
    for (const f of ["staging", "admin"]) expect(read(`infra/caddy/${f}.caddy`)).toMatch(/^\s*X-Robots-Tag "noindex/m);
  });
});

describe("speaking guides", () => {
  it("fit a search result", () => {
    for (const g of GUIDES) {
      expect(g.title.length, g.title).toBeLessThanOrEqual(60);
      expect(g.description.length, g.slug).toBeLessThanOrEqual(160);
    }
  });

  it("have no emoji and no long dashes", () => {
    for (const s of strings(GUIDES)) expect(s).not.toMatch(/[—–]|\p{Extended_Pictographic}/u);
  });
});
