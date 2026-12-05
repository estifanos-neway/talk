#!/usr/bin/env node
/**
 * Makes (or refreshes) the permanent test learner the live check uses, and prints a new desktop key for it on stdout,
 * once, for `talk-secret set TALK_LIVE_CHECK_KEY`. Run inside the web container of the site it is for, so the database
 * address never leaves it:
 *
 *   sudo docker compose -p talk -f infra/compose.yml exec -T web node scripts/live-check-account.mjs \
 *     | sudo talk-secret set TALK_LIVE_CHECK_KEY
 *   (staging: -p talk-staging -f infra/compose.yml -f infra/compose.staging.yml, and talk-secret ... --file staging)
 *
 * The learner is `live-check@talk.test`, marked as a test account (left out of the dashboard's numbers), with no
 * password and no way to sign in on the site: only its key works, for uploads. Older keys of this learner stop
 * working. Its recordings are deleted by the check itself.
 */
import crypto from "node:crypto";
import postgres from "postgres";

const URL = process.env.DATABASE_URL;
if (!URL) {
  console.error("DATABASE_URL is not set: run this inside the web container.");
  process.exit(2);
}
const ID = "live-check";
const sql = postgres(URL, { max: 1, onnotice: () => {} });
try {
  await sql`
    insert into "user" (id, name, email, email_verified, is_test, created_at, updated_at)
    values (${ID}, 'Live check', 'live-check@talk.test', true, true, now(), now())
    on conflict (id) do update set is_test = true, updated_at = now()`;
  await sql`delete from desktop_keys where user_id = ${ID}`;
  const token = `talk_${crypto.randomBytes(24).toString("base64url")}`;
  await sql`
    insert into desktop_keys (id, user_id, label, token_hash, created_at)
    values (${crypto.randomUUID()}, ${ID}, 'Live check', ${crypto.createHash("sha256").update(token).digest("hex")}, now())`;
  process.stdout.write(token);
  console.error("Made the live check learner's key. Save it with talk-secret; it is not shown again.");
} finally {
  await sql.end();
}
