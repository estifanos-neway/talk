#!/usr/bin/env node
/**
 * Staging only: removes the test accounts that rehearsals and the nightly run leave behind (`user.is_test`, made more
 * than a day ago), and everything they own (every table cascades from the user). The live check's permanent learner
 * stays. Refuses to run unless the site's address is the staging one. Run inside staging's web container:
 *
 *   docker compose -p talk-staging -f infra/compose.yml -f infra/compose.staging.yml exec -T web node scripts/staging-clean.mjs
 */
import postgres from "postgres";

const site = process.env.BETTER_AUTH_URL || "";
if (!/^https?:\/\/(staging\.|[^/]*-staging\.|127\.0\.0\.1:3400|localhost:3400)/.test(site)) {
  console.log(`[staging-clean] refused: ${site || "no BETTER_AUTH_URL"} is not staging`);
  process.exit(2);
}
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
try {
  const gone = await sql`
    delete from "user" where is_test and id <> 'live-check' and created_at < now() - interval '1 day' returning id`;
  console.log(`[staging-clean] removed ${gone.length} test accounts`);
} finally {
  await sql.end();
}
