import { expect, test } from "@playwright/test";
import { agreeToRecording, onScreen, sessionUser, signUpByEmail, talkThenFinish } from "../lib/learner";
import { db, latestEmail, SITE, testEmail } from "../lib/standins";

/**
 * A new visitor: Explore Talk, the warm-up recording, feedback, a try at a better version, their level and path,
 * then Create an account by email. The email link signs them in, and everything they did as a guest is in the account.
 * Plan: "Guest start" and "Guest into account". Runs at phone and desktop size.
 */
test("a guest reaches a level, makes an account by email, and keeps their work", async ({ page }) => {
  await test.step("first screen", async () => {
    await page.goto("/?utm_source=e2e&utm_content=post-1"); // a link from one of our posts
    await expect(page).toHaveURL(/\/welcome/);
    await page.waitForLoadState("networkidle"); // the buttons work once the page has loaded its scripts
    await page.getByRole("button", { name: "Explore Talk" }).click();
    await expect(onScreen(page, "What would you like to speak better for?")).toBeVisible();
  });

  const guest = await sessionUser(page);
  expect(guest?.isAnonymous, "Explore Talk makes a guest").toBe(true);

  await test.step("warm-up recording", async () => {
    await page.getByRole("button", { name: "Meetings at work" }).click();
    await expect(onScreen(page, "Let's warm up", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "Start talking" }).click();
    await agreeToRecording(page);
    await expect(onScreen(page, /keep going for \d+s/)).toBeVisible();
    // The screen asks for half a minute before Finish counts.
    await talkThenFinish(page, 31);
  });

  await test.step("feedback arrives", async () => {
    await expect(onScreen(page, "Listen to this bit.")).toBeVisible({ timeout: 90_000 });
    await page.getByRole("button", { name: "Next" }).click();
    await expect(onScreen(page, "Now try it like this.")).toBeVisible();
  });

  await test.step("a try at the better version", async () => {
    await page.getByRole("button", { name: "Say it" }).click();
    await page.waitForTimeout(4000);
    await page.getByRole("button", { name: "Finish" }).click();
    const moveOn = page.getByRole("button", { name: "Move on for now" });
    const next = page.getByRole("button", { name: /^(Next|Continue)$/ });
    await expect(moveOn.or(next).first()).toBeVisible({ timeout: 60_000 });
    await moveOn.or(next).first().click();
  });

  await test.step("level and path", async () => {
    await expect(onScreen(page, "Here's where you are", { exact: false })).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: "Let's see your path" }).or(page.getByRole("link", { name: "Let's see your path" })).click();
    await expect(page.getByRole("heading", { name: "Your path.", exact: true })).toBeVisible();
    await expect(onScreen(page, /1 min spoken/)).toBeVisible();
    // The invitation to keep it, over the path.
    await expect(page.getByRole("heading", { name: "Keep your path." })).toBeVisible();
  });

  const email = testEmail("guest");
  await test.step("create an account by email", async () => {
    await page.getByRole("button", { name: "Create an account" }).or(page.getByRole("link", { name: "Create an account" })).first().click();
    await expect(page).toHaveURL(/\/signup/);
    await signUpByEmail(page, email);
  });

  await test.step("the email link signs them in", async () => {
    const mail = await latestEmail(email);
    expect(mail.subject).toBe("Check your email for Talk");
    expect(mail.text).toContain("The link works for a day.");
    expect(mail.link, "the email has a link").toBeTruthy();
    expect(new URL(mail.link!).origin).toBe(new URL(SITE).origin);
    await page.goto(mail.link!);
    await page.waitForLoadState("networkidle");
    await expect(page).not.toHaveURL(/\/(welcome|login|signup|check-email)/);
    const user = await sessionUser(page);
    expect(user?.email).toBe(email);
    expect(user?.isAnonymous ?? false).toBe(false);
  });

  await test.step("the guest's work is in the account", async () => {
    const user = (await sessionUser(page))!;
    const sql = db();
    await expect.poll(async () => (await sql`select count(*)::int as n from sessions where user_id = ${user.id}`)[0].n).toBeGreaterThanOrEqual(1);
    await expect.poll(async () => (await sql`select count(*)::int as n from speech_usage where user_id = ${user.id}`)[0].n).toBeGreaterThanOrEqual(1);
    await expect.poll(async () => (await sql`select count(*)::int as n from "user" where id = ${guest!.id}`)[0].n, { message: "the empty guest is removed" }).toBe(0);
    const [{ is_test }] = await sql`select is_test from "user" where id = ${user.id}`;
    expect(is_test, "test addresses are marked as test accounts").toBe(true);
    const [from] = await sql`select source, content from signup_sources where user_id = ${user.id}`;
    expect(from, "the link they came through is kept with the account").toEqual({ source: "e2e", content: "post-1" });
    await page.goto("/path");
    await expect(onScreen(page, /1 min spoken/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Keep your path." })).toHaveCount(0);
  });
});
