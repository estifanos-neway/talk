import { expect, test } from "@playwright/test";
import { go, sessionUser, signedInLearner } from "../lib/learner";
import { testEmail } from "../lib/standins";

/**
 * Talk moved to a new domain (src/lib/site-address.ts). On the test stack 127.0.0.1 is the site's address and
 * 127.0.0.2 (the same machine) the one it had before, so cookies made there are missing here, as after a real move.
 */
const NEW = process.env.E2E_BASE_URL || "http://127.0.0.1:3200";
const OLD = NEW.replace("127.0.0.1", "127.0.0.2");
test.skip(OLD === NEW, "the stack runs on another address");

test("a guest who opens the old address goes on at the new one with everything they had", async ({ page }) => {
  const res = await page.request.post(`${OLD}/api/auth/sign-in/anonymous`, { data: {}, headers: { origin: OLD } });
  expect(res.ok()).toBe(true);
  const { user } = await res.json();
  expect(await sessionUser(page), "nobody is known at the new address yet").toBeNull();
  await go(page, `${OLD}/progress?from=bookmark`);
  expect(new URL(page.url()).origin).toBe(NEW);
  expect((await sessionUser(page))?.id).toBe(user.id);
});

test("someone signed in at both addresses stays who they are, and a guest's data comes along", async ({ page }) => {
  const res = await page.request.post(`${OLD}/api/auth/sign-in/anonymous`, { data: {}, headers: { origin: OLD } });
  const guest = (await res.json()).user.id;
  const me = await signedInLearner(page, testEmail("moved"));
  await go(page, `${OLD}/path`);
  expect(new URL(page.url()).origin).toBe(NEW);
  expect((await sessionUser(page))?.id).toBe(me!.id);
  const { db } = await import("../lib/standins");
  expect(await db()`select id from "user" where id = ${guest}`).toHaveLength(0);
});

test("old links open the same page, and apps keep their connection", async ({ request }) => {
  const page = await request.get(`${OLD}/pricing?ref=youtube`, { maxRedirects: 0 });
  expect(page.status()).toBe(301);
  expect(page.headers()["location"]).toBe(`${NEW}/pricing?ref=youtube`);
  expect((await request.get(`${OLD}/api/health`, { maxRedirects: 0 })).status()).toBe(200);
  const upload = await request.post(`${OLD}/api/uploads`, { data: "audio", maxRedirects: 0 });
  expect(upload.status(), "an upload is answered, never redirected").toBeGreaterThanOrEqual(400);
  // A token that was used or made up signs nobody in.
  const arrive = await request.get("/api/moved/arrive?token=made-up&to=//evil.example", { maxRedirects: 0 });
  expect(arrive.headers()["location"]).toBe("/");
  expect(arrive.headers()["set-cookie"] ?? "").not.toContain("session_token=");
});
