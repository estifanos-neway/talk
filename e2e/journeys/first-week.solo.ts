import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { desktopKey } from "../lib/desktop";
import { agreeToRecording, go, longVoiceWav, onScreen, PASSWORD, sessionUser, signedInLearner, signInByEmail, signUpByEmail, talkThenFinish, uploadFile } from "../lib/learner";
import { allEmails, db, emailWithSubject, latestEmail, moveClock, recordingsOf, runRemindersNow, setMinutesLeft, SITE, usedSeconds } from "../lib/standins";

/**
 * A new learner's first seven days, on a moving test clock, for three people at once: a visitor from a post who starts
 * without an account (New York), someone with a free account (India), and someone whose desktop app records their
 * calls and who never opens the site (London). The clock goes hour by hour and the reminders run each hour, as the
 * worker does, so every email arrives at the time a real one would. Solo: it moves the clock of the whole stack.
 */
const { Uploader } = createRequire(__filename)("../../desktop/src/uploader.cjs") as {
  Uploader: new (o: { dir: string; settings: object; log: () => void; onNoMinutes?: (message: string) => void }) => { enqueue(r: object): Promise<void>; pendingCount(): number };
};

const HOUR = 3600_000;
const NEW_YORK = "America/New_York"; // UTC-5 or -4
const INDIA = "Asia/Kolkata"; // UTC+5:30
const LONDON = "Europe/London";
/** Emails about the account itself; the rest is what Talk sends unasked. */
const ACCOUNT_EMAILS = ["Check your email for Talk"];

/** Midnight UTC on the first Monday at least a day ahead: day 1. */
const monday = (() => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
  return d.getTime();
})();

interface Got {
  day: number;
  hour: number;
  subject: string;
  text: string;
  html: string;
}

class Week {
  /** Hours since the start of day 1, UTC. */
  private at = 0;
  private people = new Map<string, { zone: string; seen: Set<string>; got: Got[] }>();

  follow(email: string, zone: string) {
    this.people.set(email, { zone, seen: new Set(), got: [] });
  }

  /** What Talk sent this person unasked, by their own day and hour. */
  got(email: string): Got[] {
    return this.people.get(email)!.got;
  }

  onDay(email: string, day: number) {
    return this.got(email).filter((g) => g.day === day);
  }

  /** Goes on to `utcHour` on `day`, stopping at every whole hour for the reminders. */
  async to(day: number, utcHour: number) {
    const target = (day - 1) * 24 + utcHour;
    while (this.at < target) {
      this.at = Math.min(target, Math.floor(this.at) + 1);
      await moveClock({ offsetMs: monday + this.at * HOUR - Date.now() });
      await new Promise((r) => setTimeout(r, 220)); // the site reads the test clock at most every 200 ms
      await runRemindersNow();
      await this.collect();
    }
  }

  async collect() {
    for (const [email, p] of this.people) {
      for (const mail of (await allEmails(email)).reverse()) {
        if (p.seen.has(mail.id)) continue;
        p.seen.add(mail.id);
        if (ACCOUNT_EMAILS.includes(mail.subject)) continue;
        const parts = new Intl.DateTimeFormat("en-CA", { timeZone: p.zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(monday + this.at * HOUR));
        const get = (t: string) => Number(parts.find((x) => x.type === t)!.value);
        p.got.push({ day: (Date.UTC(get("year"), get("month") - 1, get("day")) - monday) / (24 * HOUR) + 1, hour: get("hour"), subject: mail.subject, text: mail.text, html: mail.html });
      }
    }
  }
}

async function personIn(browser: Browser, zone: string): Promise<Page> {
  const context = await browser.newContext({ timezoneId: zone, permissions: ["microphone"], viewport: { width: 412, height: 860 } });
  return context.newPage();
}

/** Today opens and offers something to do next. */
async function todayOffers(page: Page, action: string | RegExp) {
  await go(page, "/");
  if (new URL(page.url()).pathname === "/goal") {
    await page.getByRole("button", { name: "Continue" }).click();
    await page.waitForURL((u) => u.pathname === "/");
  }
  await expect(page.locator("a").filter({ hasText: action }).filter({ visible: true }).first()).toBeVisible();
}

test.afterAll(async () => {
  await moveClock({ offsetMs: 0 });
});

test("the first week: a visitor from a post, a free account, and someone who only uses the desktop app", async ({ browser }) => {
  test.setTimeout(8 * 60_000);
  const week = new Week();
  const run = Date.now().toString(36);
  // Not *.test addresses: those are test accounts, which don't start with the reminder on as real people do.
  // `.invalid` never reaches anyone, and the stack catches every email anyway.
  const [visitorEmail, freeEmail, deskEmail] = ["visitor", "free", "desk"].map((who) => `${who}-${run}@first-week.invalid`);
  week.follow(visitorEmail, NEW_YORK);
  week.follow(freeEmail, INDIA);
  week.follow(deskEmail, LONDON);
  const [visitor, free, desk] = await Promise.all([personIn(browser, NEW_YORK), personIn(browser, INDIA), personIn(browser, LONDON)]);

  let seconds = 60;
  let deskId = "";
  let record: (source: "meeting" | "dictation") => Promise<void>;
  const told: string[] = [];
  let freeId = "";
  let visitorId = "";

  await test.step("day 1, desktop only: sign up, connect the app, never come back; the first call brings feedback", async () => {
    await week.to(1, 9);
    deskId = (await signedInLearner(desk, deskEmail)).id;
    const token = await desktopKey(desk);
    await expect.poll(async () => (await db()`select value from app_state where user_id = ${deskId} and key = 'time_zone'`)[0]?.value).toBe(LONDON);
    await desk.close();
    const settings = { isConfigured: () => true, get: (k: string) => (k === "token" ? token : SITE) };
    const app = new Uploader({ dir: fs.mkdtempSync(path.join(os.tmpdir(), "talk-week-")), settings, log: () => {}, onNoMinutes: (m) => told.push(m) });
    record = async (source) => {
      const before = (await recordingsOf(deskId)).length;
      const voice = longVoiceWav(++seconds); // never the same bytes twice: that would be the same recording sent again
      await app.enqueue({ mic: voice, others: source === "meeting" ? voice : null, topic: null, source });
      expect(app.pendingCount()).toBe(0);
      if (told.length) return;
      await expect.poll(async () => (await recordingsOf(deskId)).slice(before).map((r) => r.status), { timeout: 60_000 }).toEqual(["done"]);
      await new Promise((r) => setTimeout(r, 1000)); // the note goes out just after the job is done
      await week.collect();
    };
    await record("meeting");
    expect(week.onDay(deskEmail, 1).map((g) => g.subject)).toEqual(["Your feedback is ready"]);
  });

  await test.step("day 1, free account: signs up in the evening, and isn't reminded minutes later", async () => {
    await week.to(1, 13.25); // 18:45 in India; reminders go out at 19:00
    freeId = (await signedInLearner(free, freeEmail)).id;
    await expect(onScreen(free, "What would you like to speak better for?")).toBeVisible();
    await uploadFile(free, { name: "update.wav", mimeType: "audio/wav", buffer: longVoiceWav(200) });
    await agreeToRecording(free);
    await expect.poll(async () => (await recordingsOf(freeId)).map((r) => r.status), { timeout: 60_000 }).toEqual(["done"]);
    await todayOffers(free, "Continue");
    await week.to(1, 16);
    expect(week.got(freeEmail), "no reminder on the evening they signed up, no email about an upload they watched").toEqual([]);
  });

  await test.step("day 1, visitor from a post: starts without an account", async () => {
    await week.to(1, 17);
    await go(visitor, "/?utm_source=tiktok&utm_content=week");
    await visitor.getByRole("button", { name: "Explore Talk" }).click();
    await visitor.getByRole("button", { name: "Meetings at work" }).click();
    await visitor.getByRole("button", { name: "Start talking" }).click();
    await agreeToRecording(visitor);
    await talkThenFinish(visitor, 31);
    await expect(onScreen(visitor, "Listen to this bit.")).toBeVisible({ timeout: 90_000 });
    await go(visitor, "/"); // they close Talk here, and open it again
    await expect(onScreen(visitor, "Listen to this bit."), "they go on where they left").toBeVisible();
    await visitor.getByRole("button", { name: "Next" }).click();
    await visitor.getByRole("button", { name: "Say it" }).click();
    await visitor.waitForTimeout(4000);
    await visitor.getByRole("button", { name: "Finish" }).click();
    await visitor.getByRole("button", { name: /^(Move on for now|Next|Continue)$/ }).first().click({ timeout: 60_000 });
    await visitor.getByRole("button", { name: "Let's see your path" }).or(visitor.getByRole("link", { name: "Let's see your path" })).click({ timeout: 60_000 });
    await expect(visitor.getByRole("heading", { name: "Your path.", exact: true })).toBeVisible();
    await todayOffers(visitor, "Continue");
    visitorId = (await sessionUser(visitor))!.id;
  });

  await test.step("day 2: the visitor's minutes run out, they make an account, and everything comes along", async () => {
    await week.to(2, 17);
    await todayOffers(visitor, "Continue");
    const used = await usedSeconds(visitorId);
    expect(used).toBeGreaterThan(20);
    await setMinutesLeft({ userId: visitorId }, 0);
    await go(visitor, "/");
    await expect(onScreen(visitor, "You've come a long way.")).toBeVisible();
    await go(visitor, "/signup");
    await signUpByEmail(visitor, visitorEmail);
    await go(visitor, (await latestEmail(visitorEmail)).link!);
    const account = (await sessionUser(visitor))!;
    expect(account.email).toBe(visitorEmail);
    visitorId = account.id;
    expect(await recordingsOf(visitorId)).toHaveLength(1);
    const limits = await (await visitor.request.get("/api/limits")).json();
    expect(limits, "a new account starts with its own full minutes").toMatchObject({ plan: "free", planMin: 60, leftMin: 60 });
    await todayOffers(visitor, "Continue");
  });

  await test.step("days 2 and 3: practice counts for its own day, and a met goal means no reminder", async () => {
    const [{ at }] = await db()`select max(created_at) as at from sessions where user_id = ${freeId}`;
    expect(new Date(at as string).getTime()).toBeGreaterThan(monday);
    await week.to(3, 5); // 10:30 in India
    // Setup: six minutes yesterday and ten today (path.spec.ts earns them in the lesson player).
    const practise = (minutes: number, daysAgo: number) =>
      db()`insert into practice_log (user_id, ref, at, minutes, kind) values (${freeId}, ${`step:week:${minutes}:${daysAgo}`}, ${new Date(monday + (2 - daysAgo) * 24 * HOUR + 4 * HOUR).toISOString()}, ${minutes}, 'step')`;
    await practise(6, 1);
    await todayOffers(free, "Continue");
    await expect(onScreen(free, "0 of 10 min").filter({ visible: true }).first()).toBeVisible();
    await expect(free.getByText("yesterday was a rest day").filter({ visible: true }), "they did practise yesterday").toHaveCount(0);
    await practise(10, 0);
    await go(free, "/");
    await expect(onScreen(free, "10 of 10 min").filter({ visible: true }).first()).toBeVisible();
  });

  await test.step("days 2 to 4: the desktop learner's calls, one of them late at night", async () => {
    await week.to(3, 10);
    expect(week.onDay(deskEmail, 2).map((g) => g.hour), "a day without a recording has the 19:00 reminder").toEqual([19]);
    await record("meeting");
    await record("dictation");
    await week.to(3, 22.5);
    await record("meeting");
    expect(week.onDay(deskEmail, 3).map((g) => [g.hour, g.subject]), "two recordings and an evening bring one email").toEqual([[10, "Your feedback is ready"]]);
    await week.to(4, 9);
    expect(week.onDay(deskEmail, 4).map((g) => [g.hour, g.subject]), "the late call's feedback comes in the morning").toEqual([[8, "Your feedback is ready"]]);
    expect(week.onDay(freeEmail, 3), "the free learner met the goal on day 3").toEqual([]);
  });

  await test.step("day 5: minutes run out; Talk says so and stops reminding", async () => {
    await week.to(5, 5);
    await setMinutesLeft({ userId: freeId }, 0);
    await setMinutesLeft({ userId: deskId }, 0);
    await free.evaluate(() => sessionStorage.clear()); // a new visit
    await todayOffers(free, "Continue");
    await expect(onScreen(free, "This month's minutes are used.").filter({ visible: true })).toBeVisible();
    await week.to(5, 10);
    await record("meeting");
    expect(told, "the desktop app has something to show").toHaveLength(1);
    const mail = await emailWithSubject(deskEmail, "Your minutes for this month are used");
    expect(mail.text).toContain("15 more arrive on");
    await week.collect();
    await week.to(6, 10);
    await record("dictation");
    await week.to(6, 23);
    expect(week.onDay(deskEmail, 5)).toHaveLength(1);
    expect(week.onDay(deskEmail, 6), "said once, not for every recording").toEqual([]);
    expect([...week.onDay(freeEmail, 5), ...week.onDay(freeEmail, 6)], "nothing they could do about a reminder").toEqual([]);
  });

  await test.step("day 6: the visitor stops the emails from one of them, and none comes on day 7", async () => {
    const last = week.got(visitorEmail).at(-1)!;
    expect(week.got(visitorEmail).map((g) => [g.day, g.hour])).toEqual([[2, 19], [3, 19], [4, 19], [5, 19]]);
    const off = (last.html + last.text).match(/https?:\/\/[^\s"'<>]+\/reminders\/off\?t=[^\s"'<>]+/)![0];
    await go(visitor, off);
    await expect(visitor.getByText("Talk won't send you daily reminders or feedback emails any more.")).toBeVisible();
    await week.to(8, 12);
    expect(week.got(visitorEmail)).toHaveLength(4);
    await todayOffers(visitor, "Continue");
  });

  await test.step("the whole week: never two emails on one day, never at night", async () => {
    for (const email of [visitorEmail, freeEmail, deskEmail]) {
      const got = week.got(email);
      expect(new Set(got.map((g) => g.day)).size, `${email}: ${got.map((g) => `day ${g.day} ${g.hour}h ${g.subject}`).join("; ")}`).toBe(got.length);
      for (const g of got) expect(g.hour).toBeGreaterThanOrEqual(8);
      for (const g of got) expect(g.hour).toBeLessThan(22);
      await test.info().attach(email.split("-")[0], { body: got.map((g) => `day ${g.day}, ${g.hour}:00  ${g.subject}`).join("\n"), contentType: "text/plain" });
    }
  });

  await test.step("the desktop learner opens Talk after a week and finds their path", async () => {
    const back = await personIn(browser, LONDON);
    await signInByEmail(back, deskEmail, PASSWORD);
    await back.waitForURL((u) => u.pathname !== "/login");
    await todayOffers(back, "Continue");
    await go(back, "/path");
    await expect(back.getByRole("heading", { name: "Your path.", exact: true })).toBeVisible();
  });
});
