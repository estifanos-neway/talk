import { expect, test } from "@playwright/test";
import { agreeToRecording, go, longVoiceWav, onScreen, signedInLearner, uploadFile } from "../lib/learner";
import { testEmail } from "../lib/standins";

/**
 * A listen step: Next waits until the learner has heard the clip, so the clip must be heard to its end in every
 * browser. Safari (iPhone) asks for audio in byte ranges and never finds the end of a clip sent in one piece; then
 * the pause icon stays and Next never unlocks (December 2026, the owner was stuck on his iPhone). Chrome doesn't mind,
 * which is why the other journeys missed it. This journey also runs in WebKit at iPhone size (E2E_WEBKIT=1).
 */
test("lesson audio answers in byte ranges, the way Safari asks for it", async ({ page }) => {
  await signedInLearner(page, testEmail("ranges"));
  // Safari's first request for any media is "bytes=0-1"; it needs a 206 with the full size to know where the clip ends.
  const res = await page.request.get(`/api/speech?text=${encodeURIComponent("Thanks for waiting.")}`, { headers: { Range: "bytes=0-1" } });
  expect(res.status(), "a range request gets part of the file").toBe(206);
  expect(res.headers()["content-range"]).toMatch(/^bytes 0-1\/\d+$/);
  expect((await res.body()).length).toBe(2);
  const whole = await page.request.get(`/api/speech?text=${encodeURIComponent("Thanks for waiting.")}`);
  expect(whole.headers()["accept-ranges"]).toBe("bytes");
});

test("a listen step: the clip plays to its end, the button goes back to play, and Next unlocks", async ({ page }) => {
  await signedInLearner(page, testEmail("listen"));

  await test.step("a three-minute recording builds a chapter", async () => {
    await uploadFile(page, { name: "standup.wav", mimeType: "audio/wav", buffer: longVoiceWav(200) });
    await agreeToRecording(page);
    await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
    await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 120_000 });
    await go(page, "/path");
    const chapter = page.locator("a[href^='/path/']:not([href^='/path/quick']):not([href^='/path/moments'])").filter({ visible: true }).filter({ hasText: /min/ }).first();
    await go(page, (await chapter.getAttribute("href"))!);
  });

  await test.step("on the first step to hear, Next waits for the clip, then unlocks when it ends", async () => {
    const next = page.getByRole("button", { name: /^(Next|Finish)$/ }).filter({ visible: true }).first();
    const play = page.getByRole("button", { name: /^Play/ }).filter({ visible: true }).first();
    // Walk past steps that have nothing to hear (they're open already) until one asks to listen.
    for (let i = 0; i < 6 && !(await play.count()); i++) {
      await expect(next, "a step with nothing to hear is open").toBeEnabled();
      const title = await page.getByRole("heading", { level: 1 }).filter({ visible: true }).first().innerText();
      await next.click();
      await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true }).first()).not.toHaveText(title);
    }
    await expect(play, "the chapter has a step to listen to").toBeVisible();
    const name = (await play.getAttribute("aria-label"))!;
    if (await page.getByText("Tap play", { exact: true }).count()) await expect(next).toBeDisabled();

    await play.click();
    // The same button: its label says Pause while it plays, and goes back to Play when the clip is over.
    const same = page.getByRole("button", { name: new RegExp(`^(Play|Pause)${escape(name.slice("Play".length))}$`) }).first();
    await expect(same).toHaveAttribute("aria-label", /^Pause/, { timeout: 5000 }).catch(() => {}); // a short clip may finish first
    await expect(same, "the button goes back to play at the end").toHaveAttribute("aria-label", /^Play/, { timeout: 30_000 });
    await expect(next, "Next unlocks once the clip has been heard").toBeEnabled({ timeout: 5000 });
  });
});

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
