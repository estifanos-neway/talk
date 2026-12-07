// After a journey that signs the app in fails: what the test stack's database says about that learner, to tell "the
// app never claimed its sign-in token" from "it claimed it but the web view kept no session". Counts and times only.
//   node e2e/stack/server-saw.mjs <email>      (E2E_DATABASE_URL, default the stack's database)
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const req = createRequire(path.join(root, "package.json"));
const postgres = (await import(req.resolve("postgres"))).default;
const sql = postgres(process.env.E2E_DATABASE_URL || "postgres://talk:talk@127.0.0.1:5432/talk_e2e", { max: 1 });
const email = process.argv[2];
try {
  const [now] = await sql`select now() as now`;
  const sessions = await sql`
    select s.created_at, s.updated_at, s.expires_at from auth_session s join "user" u on u.id = s.user_id
    where u.email = ${email} order by s.created_at`;
  const tokens = await sql`
    select created_at, expires_at from auth_verification where identifier like 'one-time-token:%' order by created_at`;
  console.log(`[server-saw] now ${now.now.toISOString()}; ${email}: ${sessions.length} session(s)`);
  for (const s of sessions) console.log(`  session made ${s.created_at.toISOString()}, updated ${s.updated_at.toISOString()}, ends ${s.expires_at.toISOString()}`);
  console.log(`[server-saw] one-time sign-in tokens not yet claimed: ${tokens.length}`);
  for (const t of tokens) console.log(`  token made ${t.created_at.toISOString()}, ends ${t.expires_at.toISOString()}`);
} finally {
  await sql.end();
}
