import { expect, test } from "@playwright/test";
import { go, onScreen, signedInLearner } from "../lib/learner";
import { allEmails, db, latestEmail, moveClock, runRemindersNow, SITE, testEmail } from "../lib/standins";

/**
 * Plan: "Reminders". The daily reminder, on a moving test clock: it arrives once at the learner's chosen local time,
 * stays quiet on a day the goal is already met, and the email's own link turns it off without signing in.
 * Solo: it moves the clock of the whole stack.
 */
test.use({ timezoneId: "Africa/Addis_Ababa", locale: "en-GB" }); // UTC+3 all year

const ADDIS = 3 * 3600_000;
const HOUR = 3600_000;
/** The next moment it's hh:mm in Addis Ababa, at least a day ahead of the real time, as a clock offset. */
function offsetTo(hh: number, mm: number, daysAhead: number): number {
  const now = Date.now();
  const local = new Date(now + ADDIS);
  const target = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + daysAhead, hh, mm) - ADDIS;
  return target - now;
}

test.afterAll(async () => {
  await moveClock({ offsetMs: 0 });
});

test("the daily reminder comes once at the chosen time, stays quiet when the goal is met, and turns off from the email", async ({ page, browser }) => {
  const email = testEmail("reminder");
  const me = await signedInLearner(page, email);
  const sql = db();

  await test.step("turn it on for 08:00, by email", async () => {
    await go(page, "/settings");
    await expect.poll(async () => (await sql`select value from app_state where user_id = ${me.id} and key = 'time_zone'`)[0]?.value, { message: "the browser's time zone is saved" }).toBe("Africa/Addis_Ababa");
    await page.reload();
    await page.waitForLoadState("networkidle");
    const toggle = page.getByRole("switch", { name: "Daily reminder" }).filter({ visible: true });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await page.getByLabel("Time").filter({ visible: true }).selectOption({ label: "08:00" });
    await expect(onScreen(page, "08:00 · by email")).toBeVisible();
    await expect(onScreen(page, "Times are in your time zone (Africa/Addis Ababa).", { exact: false })).toBeVisible();
  });

  await test.step("before 08:00 nothing is sent", async () => {
    await moveClock({ offsetMs: offsetTo(7, 40, 1) });
    const out = await runRemindersNow();
    expect(out[me.id]).toBeUndefined();
    expect(await allEmails(email)).toHaveLength(1); // only the sign-up email
  });

  let offLink = "";
  await test.step("at 08:05 one reminder arrives, opening Talk on Continue", async () => {
    await moveClock({ offsetMs: offsetTo(8, 5, 1) });
    expect((await runRemindersNow())[me.id]).toBe("email");
    const mail = await latestEmail(email);
    expect(mail.subject).not.toMatch(/stand-in/i);
    expect(mail.link).toBe(`${SITE}/continue?from=reminder`);
    expect(mail.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    offLink = (mail.html + mail.text).match(/https?:\/\/[^\s"'<>]+\/reminders\/off\?t=[^\s"'<>]+/)?.[0] ?? "";
    expect(offLink, "the email has a link to stop the reminders").toBeTruthy();
    await go(page, mail.link!);
    await expect(page).not.toHaveURL(/\/(welcome|login|continue)/);
  });

  await test.step("a second run the same day sends nothing", async () => {
    await moveClock({ advanceMs: 10 * 60_000 });
    expect((await runRemindersNow())[me.id]).toBeUndefined();
    expect(await allEmails(email)).toHaveLength(2);
  });

  await test.step("the next day, with today's goal already met, it stays quiet", async () => {
    await moveClock({ offsetMs: offsetTo(7, 0, 2) });
    // Setup: ten minutes of lessons this morning (the learning path journey covers earning them in the player).
    await sql`insert into practice_log (user_id, ref, at, minutes, kind) values (${me.id}, ${"step:e2e:0:" + Date.now()}, ${new Date(Date.now() + offsetTo(7, 0, 2)).toISOString()}, 10, 'step')`;
    await moveClock({ offsetMs: offsetTo(8, 5, 2) });
    expect((await runRemindersNow())[me.id]).toBe("met");
    expect(await allEmails(email)).toHaveLength(2);
  });

  await test.step("the email's link turns it off without signing in", async () => {
    const stranger = await browser.newContext();
    const p = await stranger.newPage();
    await p.goto(offLink.replace(/^https?:\/\/[^/]+/, SITE));
    await expect(p.getByText("Talk won't send you daily reminders or feedback emails any more.")).toBeVisible();
    await stranger.close();
    await moveClock({ offsetMs: offsetTo(8, 5, 3) });
    expect((await runRemindersNow())[me.id]).toBeUndefined();
    expect(await allEmails(email)).toHaveLength(2);
    await go(page, "/settings");
    await expect(page.getByRole("switch", { name: "Daily reminder" }).filter({ visible: true })).toHaveAttribute("aria-checked", "false");
  });
});
