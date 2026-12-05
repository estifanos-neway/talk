import { expect, test } from "@playwright/test";
import { agreeToRecording, go, longVoiceWav, onScreen, signedInLearner, uploadFile } from "../lib/learner";
import { testEmail } from "../lib/standins";

/**
 * TAL-53. Continue (Today's first row, the reminder's link) opens Your path, never a lesson. Quick fixes are slips Talk
 * chose, so their first screen says "A slip Talk found", not "The moment you picked", and a recording whose name ends
 * in a full stop isn't quoted with a doubled one.
 */
test("Continue opens the path; a quick fix says Talk found the slip, with the recording's name quoted once", async ({ page }) => {
  await signedInLearner(page, testEmail("quick"));

  await test.step("a recording named with a full stop builds the path", async () => {
    await uploadFile(page, { name: "Team update..wav", mimeType: "audio/wav", buffer: longVoiceWav(200) });
    await agreeToRecording(page);
    await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
    await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 120_000 });
  });

  await test.step("Continue opens Your path", async () => {
    await go(page, "/continue");
    await expect(page).toHaveURL(/\/path$/);
    await expect(page.getByRole("heading", { name: "Your path.", exact: true })).toBeVisible();
  });

  await test.step("Quick fixes: Talk found the slip", async () => {
    await page.locator("a[href^='/path/quick']").filter({ visible: true }).filter({ hasText: "Quick fixes" }).first().click();
    await expect(onScreen(page, "This is how it sounded.")).toBeVisible();
    await expect(onScreen(page, "A slip Talk found, from “Team update”.")).toBeVisible();
    await expect(onScreen(page, "The moment you picked", { exact: false })).toHaveCount(0);
    await expect(onScreen(page, ".”.", { exact: false })).toHaveCount(0);
  });
});
