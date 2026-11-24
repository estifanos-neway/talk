import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // "server-only" refuses to load outside a server bundle; tests that import server code get an empty stand-in.
  resolve: { alias: { "@": path.resolve(__dirname, "src"), "server-only": path.resolve(__dirname, "test/unit/stubs/empty.ts") } },
  test: { include: ["test/unit/**/*.test.ts"] },
});
