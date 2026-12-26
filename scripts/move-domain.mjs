#!/usr/bin/env node
/**
 * Writes Talk's new address into the repository: `node scripts/move-domain.mjs talk.example` (the plain domain).
 * Everything else about the move is in .claude/domain-move.md. Running it changes files only: read the diff, then
 * open a pull request.
 *
 * - The site's address, the contact address, the apps' default server, admin and staging names, and the docs that
 *   describe the live site get the new name.
 * - Lines marked "former address" keep the old one: they are what makes old links and installed apps keep working.
 * - Caddy keeps answering on the old names too; the site itself sends pages on (src/proxy.ts).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SITE_FILE = "src/lib/legal/site.ts";
const MARK = "former address";
/** History and reports say what was true then; the checklist, this script and tests about old addresses name it on purpose. */
const LEAVE = [/^reports\//, /^research/, /^\.claude\/domain-move\.md$/, /^docs\/(handoff|modern-gallery)/, /^scripts\/move-domain\.mjs$/, /^ops\/agent\/tests\//, /^test\/unit\/(standins|site-address|move-domain)\.test\.ts$/];
const TEXT = /\.(md|ts|tsx|js|cjs|mjs|json|ya?ml|sh|html|caddy|snippet|service|example)$|^infra\/bin\//;

const siteHost = (text) => text.match(/SITE_URL = "https:\/\/([^"/]+)"/)?.[1];

/** The files to change, as { path: new text }. `files` is { path: text }. */
export function planMove(files, to) {
  if (!/^(?!www\.)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(to)) throw new Error(`"${to}" is not a plain domain like talk.example (no https://, no www.)`);
  const from = siteHost(files[SITE_FILE] ?? "");
  if (!from) throw new Error(`No SITE_URL in ${SITE_FILE}`);
  if (from === to) throw new Error(`The site's address is already ${to}`);
  const out = {};
  for (const [file, text] of Object.entries(files)) {
    if (!text.includes(from) || LEAVE.some((re) => re.test(file)) || !TEXT.test(file)) continue;
    const next = file.startsWith("infra/caddy/") ? caddy(file, text, from, to) : text.split("\n").map((l) => (l.includes(MARK) ? l : l.replaceAll(from, to))).join("\n");
    if (next !== text) out[file] = next;
  }
  return out;
}

function caddy(file, text, from, to) {
  const site = path.basename(file, ".caddy");
  if (site === "admin") return `${text.replace(`admin.${from} {`, `admin.${to} {`)}\n# The former address.\nadmin.${from} {\n\tredir https://admin.${to}{uri} permanent\n}\n`;
  if (site === "staging") return text.replace(`staging.${from} {`, `staging.${to}, staging.${from} {`);
  return `${text.replace(`\n${from} {`, `\n${to}, ${from} {`)}\nwww.${to} {\n\tredir https://${to}{uri} permanent\n}\n`;
}

export function readRepo(root) {
  const names = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter((f) => TEXT.test(f));
  return Object.fromEntries(names.filter((f) => fs.existsSync(path.join(root, f))).map((f) => [f, fs.readFileSync(path.join(root, f), "utf8")]));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const to = process.argv[2];
  if (!to) {
    console.error("Usage: node scripts/move-domain.mjs <new domain>");
    process.exit(2);
  }
  const changes = planMove(readRepo(root), to.toLowerCase());
  for (const [file, text] of Object.entries(changes)) fs.writeFileSync(path.join(root, file), text);
  console.log(`${Object.keys(changes).length} files now say ${to}:\n${Object.keys(changes).map((f) => `  ${f}`).join("\n")}`);
}
