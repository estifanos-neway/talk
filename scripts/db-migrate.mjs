#!/usr/bin/env node
// Applies the SQL migrations in drizzle/ to DATABASE_URL. Safe to run on every start: applied ones are skipped, and
// an advisory lock keeps two starts (web and worker) from migrating at once. Plain .mjs so it runs in the slim image.
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}
const folder = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "drizzle");
const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  await sql`SELECT pg_advisory_lock(727001)`;
  await migrate(drizzle(sql), { migrationsFolder: folder });
  console.log("Database is up to date.");
} catch (err) {
  console.error("Migration failed:", err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
