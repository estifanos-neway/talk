#!/usr/bin/env node
/**
 * Fails when `next build` prerendered an API route (a .body file under .next/server/app/api). A prerendered route
 * answers from what was true at build time, where there are no keys, and is cached for a year: the phone apps' Google
 * sign-in was a permanent 404 that way. Mark the route live with `await connection()` (next/server). Runs after the build.
 */
import fs from "node:fs";
import path from "node:path";

const root = path.join(process.cwd(), ".next/server/app/api");
const found = [];
const walk = (dir) => {
  for (const e of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".body")) found.push(path.relative(root, p).replace(/\.body$/, ""));
  }
};
walk(root);
if (found.length) {
  console.error(`These API routes were prerendered at build time and would answer from then, not live:\n${found.map((f) => `  /api/${f}`).join("\n")}\nAdd \`await connection()\` (from next/server) at the top of their handlers.`);
  process.exit(1);
}
console.log("No API route is prerendered.");
