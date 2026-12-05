import { expect, test } from "@playwright/test";
import { agreeToRecording, go, onScreen, signedInLearner, talkThenFinish } from "../lib/learner";
import { setMinutesLeft, testEmail } from "../lib/standins";

/**
 * TAL-51. Minutes run out between the warm-up and "Now try it like this": the try is refused with the way to Pro, and
 * "Move on for now" still carries the learner to their level and path, so they're never stuck in Getting to know you.
 */
test("out of minutes at the try step: Move on for now still reaches the level and path", async ({ page }) => {
  const email = testEmail("start-out");
  await signedInLearner(page, email);
  await go(page, "/start");

  await test.step("warm-up recording", async () => {
    await page.getByRole("button", { name: "Meetings at work" }).click();
    await expect(onScreen(page, "Let's warm up", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "Start talking" }).click();
    await agreeToRecording(page);
    await talkThenFinish(page, 31);
    await expect(onScreen(page, "Listen to this bit.")).toBeVisible({ timeout: 90_000 });
    await page.getByRole("button", { name: "Next" }).click();
    await expect(onScreen(page, "Now try it like this.")).toBeVisible();
  });

  await test.step("the minutes run out before the try", async () => {
    await setMinutesLeft({ email }, 0);
    await page.getByRole("button", { name: "Say it" }).click();
    await page.waitForTimeout(3000);
    await page.getByRole("button", { name: "Finish" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /minutes/i }).first()).toBeVisible({ timeout: 30_000 });
  });

  await test.step("Move on for now reaches the level and the path", async () => {
    await page.getByRole("button", { name: "Move on for now" }).click();
    await expect(onScreen(page, "Here's where you are", { exact: false })).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: "Let's see your path" }).or(page.getByRole("link", { name: "Let's see your path" })).click();
    await expect(page.getByRole("heading", { name: "Your path.", exact: true })).toBeVisible();
  });
});
