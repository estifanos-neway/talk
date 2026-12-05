import { expect, test } from "@playwright/test";
import { walkChapter } from "../lib/chapter";
import { agreeToRecording, go, longVoiceWav, onScreen, signedInLearner, uploadFile } from "../lib/learner";
import { db, testEmail } from "../lib/standins";

/**
 * Plan: "Learning path". A few minutes of speech build the path; the learner walks the first chapter to its end, and
 * the path and today's goal show it.
 */
test("a learner with a few minutes of speech gets a chapter, finishes it, and the path moves on", async ({ page }) => {
  const me = await signedInLearner(page, testEmail("path"));

  await test.step("a three-minute recording builds the path", async () => {
    await uploadFile(page, { name: "team update.wav", mimeType: "audio/wav", buffer: longVoiceWav(200) });
    await agreeToRecording(page);
    await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
    await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 120_000 });
  });

  let chapterHref = "";
  let chapterTitle = "";
  await test.step("the path shows a chapter and quick fixes", async () => {
    await go(page, "/path");
    await expect(page.getByRole("heading", { name: "Your path.", exact: true })).toBeVisible();
    const chapter = page.locator("a[href^='/path/']:not([href^='/path/quick']):not([href^='/path/moments'])").filter({ visible: true }).filter({ hasText: /min/ }).first();
    await expect(chapter).toBeVisible();
    chapterHref = (await chapter.getAttribute("href"))!;
    chapterTitle = (await chapter.innerText()).split("\n")[0].trim();
    await expect(page.locator("a[href^='/path/quick']").filter({ visible: true }).filter({ hasText: "Quick fixes" })).toBeVisible();
  });

  await test.step("the learner walks the chapter to its end", async () => {
    await go(page, chapterHref);
    const steps = await walkChapter(page);
    expect(steps.length, `steps walked: ${steps.join(" > ")}`).toBeGreaterThanOrEqual(3);
    await expect(page.getByRole("link", { name: "Back to your path" }).or(page.getByRole("link", { name: /Next stop|Continue/ })).first()).toBeVisible();
  });

  await test.step("the path and today's goal show it", async () => {
    const sql = db();
    await expect.poll(async () => (await sql`select coalesce(sum(minutes), 0)::float as m from practice_log where user_id = ${me.id}`)[0].m, { message: "lesson minutes count toward today's goal" }).toBeGreaterThan(0);
    await go(page, "/path");
    await expect(page.locator(`a[href='${chapterHref}']`).filter({ visible: true }).filter({ hasText: chapterTitle })).toHaveCount(0, { timeout: 5000 }).catch(async () => {
      // A finished chapter may stay listed (folded) as done; then it must say so.
      await expect(onScreen(page, /finished|done/i).first()).toBeVisible();
    });
  });
});
