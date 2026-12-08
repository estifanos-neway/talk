import { expect, test } from "@playwright/test";
import { go, onScreen, sessionUser } from "../lib/learner";
import { db } from "../lib/standins";

/**
 * "Getting to know you", first question: instead of a reason, a learner can type what they want to speak better for
 * (Continue appears once something is typed, and the words come back as the first warm-up topic), or skip the
 * question with "Skip, set this later".
 */
async function explore(page: import("@playwright/test").Page) {
  await go(page, "/welcome");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Explore Talk" }).click();
  await expect(onScreen(page, "What would you like to speak better for?")).toBeVisible();
}

test("a learner types their own reason and gets it as the warm-up topic", async ({ page }) => {
  await explore(page);
  await expect(page.getByRole("button", { name: "Continue" })).toHaveCount(0);
  await page.getByRole("textbox", { name: "Something else" }).fill("Talking to my kids' teachers");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(onScreen(page, "Let's warm up", { exact: false })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Talking to my kids' teachers" })).toHaveAttribute("aria-checked", "true");

  const me = await sessionUser(page);
  const [row] = await db()`select value from app_state where user_id = ${me!.id} and key = 'onboarding'`;
  expect(JSON.parse(row.value)).toMatchObject({ reason: "other", own: "Talking to my kids' teachers" });
});

test("a learner skips the question and goes on to the warm-up", async ({ page }) => {
  await explore(page);
  await page.getByRole("button", { name: "Skip, set this later" }).click();
  await expect(onScreen(page, "Let's warm up", { exact: false })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Anything you like" })).toHaveAttribute("aria-checked", "true");
});
