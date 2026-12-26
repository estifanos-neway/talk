import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { agreeToRecording, go, onScreen, signedInLearner, uploadFile } from "../lib/learner";
import { testEmail } from "../lib/standins";

/**
 * Plan: "Every page opens". Starting from the menu's pages, every link inside the site is opened (breadth first, up to
 * a limit) as a guest and as a free learner with a recording: no server error, no crash screen, no script error.
 */
const VOICE = path.resolve(__dirname, "../fixtures/voice.wav");
const START = ["/", "/path", "/path/quick", "/sessions", "/sessions/new", "/progress", "/practice", "/goals", "/goal", "/accent", "/issues", "/settings", "/plan", "/pricing", "/guides", "/privacy", "/terms", "/connect", "/continue"];
// Links that act rather than show (signing out, stopping reminders with a token, downloads) are not opened.
const SKIP = /^\/(api\/|reminders\/off|logout|desktop\/connect)|\.(zip|json|mp3|wav)$/;
const LIMIT = 76;

async function crawl(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
  const seen = new Set<string>();
  const queue = [...START];
  const opened: string[] = [];
  while (queue.length && opened.length < LIMIT) {
    const url = queue.shift()!;
    if (seen.has(url)) continue;
    seen.add(url);
    const res = await page.goto(url, { waitUntil: "load" }).catch(() => null);
    await page.waitForLoadState("networkidle").catch(() => {});
    opened.push(url);
    expect(res?.status() ?? 200, `${url} answers without a server error`).toBeLessThan(500);
    await expect(onScreen(page, /Application error|Something went wrong|Internal Server Error|This page could not be found/i), `${url} shows no crash or missing page`).toHaveCount(0);
    const links = await page.locator("a[href^='/']").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!));
    for (const href of links) {
      const clean = href.split("#")[0];
      if (clean && !SKIP.test(clean) && !seen.has(clean)) queue.push(clean);
    }
  }
  expect(errors, "no script errors on any page").toEqual([]);
  return opened;
}

test("every page opens for a guest", async ({ page }) => {
  await go(page, "/welcome");
  await page.getByRole("button", { name: "Explore Talk" }).click();
  await expect(onScreen(page, "What would you like to speak better for?")).toBeVisible();
  const opened = await crawl(page);
  expect(opened.length).toBeGreaterThan(15);
});

test("every page opens for a free learner with a recording", async ({ page }) => {
  await signedInLearner(page, testEmail("crawl"));
  await uploadFile(page, VOICE);
  await agreeToRecording(page);
  await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 90_000 });
  const opened = await crawl(page);
  expect(opened.some((u) => /^\/sessions\/[0-9a-f-]{36}/.test(u)), "the recording's own pages were opened").toBe(true);
});
