import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // Server-only modules (like the database layer) are fine to import in tests.
      "server-only": path.resolve(__dirname, "test/unit/server-only-stub.ts"),
    },
  },
  test: { include: ["test/unit/**/*.test.ts"] },
});
