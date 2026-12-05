import { expect, test, type Page } from "@playwright/test";
import { agreeToRecording, go, longVoiceWav, onScreen, signedInLearner, uploadFile } from "../lib/learner";
import { db, setFault, testEmail } from "../lib/standins";

/**
 * Plan: "Provider outages", lessons. When the AI or speech account refuses everything (no credit, a dead key), a
 * chapter can't be made and a lesson try can't be scored. The learner reads that it's paused on Talk's side and that
 * the try wasn't counted, nothing is charged, and the owner is told (once a day per provider, so this checks the
 * alert's record rather than the email, which another journey may already have had today).
 */

const CHAPTER_PAUSED = "This chapter's exercises can't be made right now because of a problem on our side";
const TRY_PAUSED = "Scoring is paused on our side for a little while, not because of anything you did. This try wasn't counted.";

const alerted = async (kind: string) => (await db()`select 1 from limit_alerts where kind = ${kind}`).length > 0;

/** Moves through the chapter (playing, choosing, going on) until a step asks for a recording. */
async function toFirstRecording(page: Page) {
  const advance = page.getByRole("button", { name: /^(Next|Finish)$/ }).filter({ visible: true }).first();
  const record = page.getByRole("button", { name: "Record" }).filter({ visible: true });
  for (let i = 0; i < 24; i++) {
    const heading = page.getByRole("heading", { level: 1 }).filter({ visible: true }).first();
    await expect(heading).toBeVisible();
    if (await record.count()) return;
    const title = await heading.innerText();
    const play = page.getByRole("button", { name: /^Play/ }).filter({ visible: true });
    if (await play.count()) {
      await play.first().click();
      await expect(advance).toBeEnabled({ timeout: 12_000 }).catch(() => {});
    }
    const choices = page.locator("main button:visible").and(page.locator(":not([aria-label^='Go to step']):not([aria-label^='Play']):not([aria-label^='Pause']):not([aria-label='Next']):not([aria-label='Finish']):not([aria-expanded])"));
    for (let k = 0; !(await advance.isEnabled()) && k < (await choices.count()); k++) {
      await choices.nth(k).click();
      await page.waitForTimeout(800);
    }
    await expect(advance).toBeEnabled({ timeout: 5000 });
    await advance.click();
    await expect(heading).not.toHaveText(title, { timeout: 30_000 }).catch(() => {});
  }
  throw new Error("No step asked for a recording.");
}

test("out of AI or speech credit: the chapter and the lesson try say it's paused on our side, nothing is charged, the owner is told", async ({ page }) => {
  const me = await signedInLearner(page, testEmail("lesson-outage"));
  await uploadFile(page, { name: "team update.wav", mimeType: "audio/wav", buffer: longVoiceWav(200) });
  await agreeToRecording(page);
  await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 120_000 });

  await go(page, "/path");
  const chapter = page.locator("a[href^='/path/']:not([href^='/path/quick']):not([href^='/path/moments'])").filter({ visible: true }).filter({ hasText: /min/ }).first();
  const href = (await chapter.getAttribute("href"))!;

  await test.step("the AI has no credit: the chapter can't be made, and says why", async () => {
    await setFault(me.id, { llm: "quota" });
    await go(page, href);
    await expect(onScreen(page, CHAPTER_PAUSED, { exact: false })).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => alerted("openai-down"), { timeout: 15_000 }).toBe(true);
    await setFault(me.id, { llm: null });
  });

  await test.step("speech scoring has no quota: the lesson try says it's paused and isn't charged", async () => {
    await go(page, href);
    await toFirstRecording(page);
    const [{ before }] = await db()`select count(*)::int as before from speech_usage where user_id = ${me.id}`;
    await setFault(me.id, { speech: "quota" });
    await page.getByRole("button", { name: "Record" }).filter({ visible: true }).click();
    await page.waitForTimeout(3000);
    await page.getByRole("button", { name: "Stop recording" }).click();
    await expect(onScreen(page, TRY_PAUSED, { exact: false })).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => alerted("azure-down"), { timeout: 15_000 }).toBe(true);
    const [{ after }] = await db()`select count(*)::int as after from speech_usage where user_id = ${me.id}`;
    expect(after).toBe(before);
    await setFault(me.id, { speech: null });
  });
});
