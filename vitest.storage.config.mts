import { defineConfig } from "vitest/config";
import path from "node:path";

// Audio store tests. Always run against a folder; also against S3 (Garage) when S3_ENDPOINT is set.
// Kept out of `npm test` so the main checks don't need a running store: `npm run test:storage`.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "server-only": path.resolve(__dirname, "test/storage/empty.ts"),
      "next/server": path.resolve(__dirname, "test/storage/next-server.ts"),
    },
  },
  test: { include: ["test/storage/**/*.test.ts"], fileParallelism: false },
});
