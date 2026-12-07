import { expect, test } from "@playwright/test";
import { go } from "../lib/learner";

/**
 * The first screen shows three ways in, in this order: Explore Talk (start as a guest), Sign in and Create an account.
 * Someone who opened a deep link keeps it through sign-in and sign-up.
 */
test("the first screen offers Explore Talk, Sign in and Create an account", async ({ page }) => {
  await go(page, "/welcome");
  const choices = page.locator("button, a").filter({ hasText: /^(Explore Talk|Sign in|Create an account)$/ });
  await expect(choices).toHaveText(["Explore Talk", "Sign in", "Create an account"]);
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await go(page, "/welcome");
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL(/\/signup$/);
});

test("a deep link opened signed out keeps where to go through Sign in and Create an account", async ({ page }) => {
  await go(page, "/progress");
  await expect(page).toHaveURL(/\/welcome\?next=%2Fprogress/);
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveAttribute("href", "/login?next=%2Fprogress");
  await expect(page.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/signup?next=%2Fprogress");
});
