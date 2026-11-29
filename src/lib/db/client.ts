import postgres from "postgres";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;

// One pool per process, kept on globalThis so dev reloads don't open a new pool each time.
const g = globalThis as unknown as { talkDb?: { db: Db; sql: postgres.Sql } };

export function getDb(): Db {
  if (g.talkDb) return g.talkDb.db;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. See .env.example.");
  const sql = postgres(url, { max: Number(process.env.DATABASE_POOL_MAX) || 10, onnotice: () => {} });
  g.talkDb = { db: drizzle(sql, { schema }), sql };
  return g.talkDb.db;
}

/** Closes the pool (tests and scripts). */
export async function closeDb() {
  const current = g.talkDb;
  g.talkDb = undefined;
  await current?.sql.end();
}
