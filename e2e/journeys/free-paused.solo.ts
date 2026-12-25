import { expect, test } from "@playwright/test";
import { go, onScreen } from "../lib/learner";
import { db, emailWithSubject, runReopenNow, testEmail } from "../lib/standins";

/**
 * The month's free recordings are used up (a provider's month is spent). A visitor from a post hears it before they
 * talk, leaves an address, and gets one email when free recordings are back. Runs alone: it pauses everyone.
 */
test("free recordings paused: said up front, one email when they're back", async ({ page }) => {
  test.setTimeout(3 * 60_000);
  const sql = db();
  await sql`insert into usage_events (user_id, at, activity, service, units, cost) values (null, now(), 'e2e-paused', 'azure-pronunciation', '{}'::jsonb, 1000)`;
  try {
    await runReopenNow(); // the site looks at the spending again now, not in 20 seconds
    await go(page, "/?utm_source=tiktok&utm_content=video-9");
    await page.getByRole("button", { name: "Explore Talk" }).click();
    await expect(onScreen(page, "Free recordings are full this month.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Start talking" })).toHaveCount(0);
    const email = testEmail("paused");
    await page.getByLabel("Your email").fill(email);
    await page.getByRole("button", { name: "Email me when it's open" }).click();
    await expect(page.getByText(`We'll email ${email} when it's open.`)).toBeVisible();
    expect(await runReopenNow(), "nothing is sent while paused").toBe(0);

    await sql`delete from usage_events where activity = 'e2e-paused'`;
    expect(await runReopenNow()).toBe(1);
    const mail = await emailWithSubject(email, "Talk is open again");
    expect(mail.link).toContain("/?utm_source=tiktok&utm_content=video-9");
    expect(await sql`select 1 from reopen_notes where email = ${email}`).toHaveLength(0);
    await go(page, mail.link!);
    await expect(onScreen(page, "What would you like to speak better for?")).toBeVisible();
  } finally {
    await sql`delete from usage_events where activity = 'e2e-paused'`;
    await runReopenNow();
  }
});
