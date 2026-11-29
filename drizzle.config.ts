import { defineConfig } from "drizzle-kit";

// Generates SQL migrations from src/lib/db/schema.ts into drizzle/. Apply them with `npm run db:migrate`.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgres://localhost/talk" },
});
