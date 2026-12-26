import { expect, test, type Page } from "@playwright/test";
import { agreeToRecording, go, onScreen, sessionUser, signedInLearner } from "../lib/learner";
import { db, testEmail } from "../lib/standins";

/**
 * Skip in "Getting to know you" leaves every step at once. A guest is asked "Have you used Talk before?" and goes to
 * sign in or straight to Today; someone with a new account goes straight to Today, without the daily goal question.
 */
async function explore(page: Page) {
  await go(page, "/welcome");
  await page.getByRole("button", { name: "Explore Talk" }).click();
  await expect(onScreen(page, "What would you like to speak better for?")).toBeVisible();
}

const skip = (page: Page) => page.getByRole("button", { name: "Skip", exact: true });
const lookAround = (page: Page) => page.getByRole("button", { name: "No, just let me look around" });

test("a new visitor skips everything and Talk stays open to them", async ({ page }) => {
  await explore(page);
  await skip(page).click();
  await expect(page.getByRole("heading", { name: "Have you used Talk before?" })).toBeVisible();
  await page.getByRole("button", { name: "Keep going" }).click();
  await expect(lookAround(page)).toBeHidden();

  await skip(page).click();
  await lookAround(page).click();
  await expect(onScreen(page, "Talk about something").filter({ visible: true }).first()).toBeVisible();
  await expect(page).toHaveURL(/\/$/);

  // For good: opening the steps again leads back to Today.
  await go(page, "/start");
  await expect(page).toHaveURL(/\/$/);
});

test("someone with an account goes from Skip to sign in", async ({ page }) => {
  await explore(page);
  await page.getByRole("button", { name: "Meetings at work" }).click();
  await expect(onScreen(page, "Let's warm up", { exact: false })).toBeVisible();
  await skip(page).click();
  await page.getByRole("button", { name: "Yes, sign me in" }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("Email").fill("someone@talk.test"); // the sheet left behind doesn't block this page
});

test("skipping while recording says so first, and sends nothing", async ({ page }) => {
  await explore(page);
  await page.getByRole("button", { name: "Meetings at work" }).click();
  await page.getByRole("button", { name: "Start talking" }).click();
  await agreeToRecording(page);
  await expect(onScreen(page, /keep going for \d+s/)).toBeVisible();
  await skip(page).click();
  await expect(onScreen(page, "You're recording.", { exact: false })).toBeVisible();
  await lookAround(page).click();
  await expect(page).toHaveURL(/\/$/);
  await page.waitForTimeout(2000); // long enough for a take to have been sent
  const me = await sessionUser(page);
  expect(await db()`select id from sessions where user_id = ${me!.id}`).toHaveLength(0);
});

test("a new account skips straight to Today", async ({ page }, info) => {
  await signedInLearner(page, testEmail(`skip-${info.project.name}`));
  await go(page, "/start");
  await skip(page).click();
  await expect(onScreen(page, "Talk about something").filter({ visible: true }).first()).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});
