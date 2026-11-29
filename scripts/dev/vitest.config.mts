import { defineConfig } from "vitest/config";

// Manual quality checks that call real AI services (cost a few cents): npx vitest run -c scripts/dev/vitest.config.mts
export default defineConfig({ test: { include: ["scripts/dev/**/*.test.ts"], testTimeout: 300000 } });
