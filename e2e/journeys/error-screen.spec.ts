import { expect, test } from "@playwright/test";
import { go, sessionUser } from "../lib/learner";
import { db } from "../lib/standins";

/**
 * TAL-50. A page that breaks in the browser shows Talk's own error screen (with the menu, Try again and the way back
 * to Today), never Next.js's bare "This page couldn't load", and the error reaches app_errors for the admin dashboard.
 */
test("a page that breaks in the browser: Talk's error screen, the way back, and the error is recorded", async ({ page }) => {
  await go(page, "/welcome");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Explore Talk" }).click();
  await expect(page.getByRole("heading", { name: "What would you like to speak better for?" })).toBeVisible();
  expect((await sessionUser(page))?.isAnonymous).toBe(true);

  const since = new Date();
  await go(page, "/standins/broken");
  await expect(page.getByRole("heading", { name: "That didn’t load." })).toBeVisible();
  await expect(page.getByText("This page couldn't load", { exact: false })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await expect
    .poll(async () => (await db()`select count(*)::int as n from app_errors where kind = 'client' and path = '/standins/broken' and at >= ${since}`)[0].n, {
      message: "the browser's error reaches app_errors",
    })
    .toBeGreaterThan(0);

  await page.getByRole("link", { name: "Back to Today" }).click();
  await expect(page).not.toHaveURL(/\/standins\/broken/);
  await expect(page.getByRole("heading", { name: "That didn’t load." })).toHaveCount(0);
});
