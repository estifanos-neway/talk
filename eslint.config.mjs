import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-test/**",
    ".next-e2e/**",
    "out/**",
    "build/**",
    // The bundled worker (scripts/build-worker.mjs).
    "dist/**",
    "next-env.d.ts",
    // The desktop app is a separate Electron project with its own conventions (CommonJS).
    "desktop/**",
    // The admin dashboard is a separate Next.js app with its own config (admin/README.md).
    "admin/**",
  ]),
]);

export default eslintConfig;
