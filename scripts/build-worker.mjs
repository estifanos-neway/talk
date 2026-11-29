#!/usr/bin/env node
// Bundles the background worker (src/worker/index.ts) into dist/worker.mjs, run with `npm run worker`.
// Packages stay in node_modules (the image keeps production dependencies); only Talk's own code is bundled.
// "server-only" is a marker for Next.js; outside Next it would throw, so it's replaced with nothing here. Likewise
// "next/server" (shared modules call connection()) gets a stand-in, src/worker/next-server-stub.ts.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
await build({
  entryPoints: [path.join(root, "src/worker/index.ts")],
  outfile: path.join(root, "dist/worker.mjs"),
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  packages: "external",
  sourcemap: true,
  tsconfig: path.join(root, "tsconfig.json"),
  alias: {
    "server-only": path.join(root, "test/unit/server-only-stub.ts"),
    "next/server": path.join(root, "src/worker/next-server-stub.ts"),
  },
  // Some packages are CommonJS and need require() in an ES module.
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
  logLevel: "warning",
});
console.log("Built dist/worker.mjs");
