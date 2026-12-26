import { expect, test } from "@playwright/test";
import { go, onScreen, sessionUser } from "../lib/learner";
import { db } from "../lib/standins";

/** Someone finds Talk through a search engine (docs/search.md). */
test("search engines may show the public pages, each with its own title, and nothing else", async ({ request }) => {
  expect(await (await request.get("/robots.txt")).text()).toMatch(/Sitemap: https:\/\/\S+\/sitemap\.xml/);
  const urls = [...(await (await request.get("/sitemap.xml")).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(urls.length).toBeGreaterThan(6);
  const titles = new Set<string>();
  for (const url of urls) {
    const res = await request.get(new URL(url).pathname, { maxRedirects: 0 });
    expect(res.status(), url).toBe(200);
    const html = await res.text();
    expect(html, url).toContain(`<link rel="canonical" href="${url}"/>`);
    expect(html, url).toContain('<meta name="robots" content="index, follow"/>');
    expect(html, url).toMatch(/property="og:image" content="[^"]+opengraph-image/);
    titles.add(html.match(/<title>([^<]+)/)![1]);
  }
  expect(titles.size, "every title is different").toBe(urls.length);
  expect(await (await request.get("/login")).text()).toContain('<meta name="robots" content="noindex, nofollow"/>');
});

test("a guide leads into the normal start, and the visit counts for that guide", async ({ page }) => {
  await go(page, "/welcome");
  await page.getByRole("link", { name: "Speaking guides" }).click();
  await page.getByRole("link", { name: /How to stop saying/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: /How to stop saying/ })).toBeVisible();
  await page.getByRole("link", { name: "Try it with your voice" }).click();
  await page.getByRole("button", { name: "Explore Talk" }).click();
  await expect(onScreen(page, "What would you like to speak better for?")).toBeVisible();
  const me = await sessionUser(page);
  const [row] = await db()`select source, content from signup_sources where user_id = ${me!.id}`;
  expect(row).toEqual({ source: "guides", content: "stop-saying-um" });
});

test("a guide that doesn't exist says so, and stays out of search", async ({ page }) => {
  await go(page, "/guides/nothing-here");
  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
  // Next has already sent the page's start when it finds out, so the answer is 200 with a noindex.
  for (const tag of await page.locator('meta[name="robots"]').all()) await expect(tag).toHaveAttribute("content", /noindex/);
  expect(await page.locator('meta[name="robots"]').count()).toBeGreaterThan(0);
});
