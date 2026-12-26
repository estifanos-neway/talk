import { expect, test, type Page } from "@playwright/test";
import { agreeToRecording, go, longVoiceWav, onScreen, signedInLearner, uploadFile } from "../lib/learner";
import { walkChapter } from "../lib/chapter";
import { db, setMinutesLeft, testEmail } from "../lib/standins";

/**
 * A learner whose minutes are used goes on practising without a score (TAL-85): in the same lesson player, with their
 * voice kept in the browser, minutes counting towards the daily goal, and not one paid call.
 */
test("minutes used: lessons go on without a score, and nothing is sent or paid for", async ({ page }) => {
  test.setTimeout(4 * 60_000);
  const email = testEmail("unscored");
  const me = await signedInLearner(page, email);
  await uploadFile(page, { name: "team update.wav", mimeType: "audio/wav", buffer: longVoiceWav(200) });
  await agreeToRecording(page);
  await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 120_000 });
  await go(page, "/path");
  const chapters = page.locator("a[href^='/path/']:not([href^='/path/quick']):not([href^='/path/moments'])").filter({ visible: true }).filter({ hasText: /min/ });
  const chapter = (await chapters.first().getAttribute("href"))!;
  await go(page, chapter); // opened once with minutes, so it is made
  await expect(page.getByRole("progressbar")).toBeVisible({ timeout: 30_000 });

  await setMinutesLeft({ email }, 0);
  const count = async (table: "usage_events" | "chapter_attempts") => {
    const sql = db();
    return (await sql`select count(*)::int as n from ${sql(table)} where user_id = ${me.id}`)[0].n as number;
  };
  const goalMinutes = async () => (await db()`select coalesce(sum(minutes), 0)::float as m from practice_log where user_id = ${me.id}`)[0].m as number;
  const [paid, tries, minutes] = [await count("usage_events"), await count("chapter_attempts"), await goalMinutes()];
  let sent = 0;
  page.on("request", (r) => void (/\/attempt$/.test(new URL(r.url()).pathname) && sent++));
  // Example voices that were never made: the browser's own voice (or none) must still let the learner go on.
  await page.route(/\/api\/speech\?.*stored=1/, (r) => r.fulfill({ status: 404, json: { error: "Not made yet." } }));

  await test.step("the lesson, to its end", async () => {
    await go(page, chapter);
    await walkUnscored(page);
    await expect(page.getByRole("heading", { name: "Practised." })).toBeVisible();
    await expect(onScreen(page, "waits for a score. Scoring is back on", { exact: false })).toBeVisible();
  });

  await test.step("it counts for today's goal, and nothing was sent, scored or paid for", async () => {
    expect(await goalMinutes()).toBeGreaterThan(minutes);
    expect(sent, "no take was uploaded").toBe(0);
    expect(await count("chapter_attempts")).toBe(tries);
    expect(await count("usage_events")).toBe(paid);
  });

  await test.step("a lesson that isn't made yet waits, with something else to practise", async () => {
    await db()`delete from chapter_content where user_id = ${me.id}`;
    await go(page, chapter);
    await expect(page.getByRole("heading", { name: "This one waits." })).toBeVisible();
    await expect(page.getByRole("link", { name: /Quick fixes, about/ })).toBeVisible();
    expect(await count("usage_events"), "no lesson was made").toBe(paid);
  });
});

/** Walks the open lesson with the shared walker, which takes whatever step is on screen. */
async function walkUnscored(page: Page) {
  const steps = await walkChapter(page);
  expect(steps.length).toBeGreaterThanOrEqual(3);
}
