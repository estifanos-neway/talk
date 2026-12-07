#!/usr/bin/env node
/**
 * Generates one welcome-page character illustration with OpenAI's image model.
 *   node scripts/gen-welcome-art.mjs <name> <prompt-file> [--transparent]
 * Saves design/concepts/welcome/<name>.png and prints the response's token usage.
 * With USAGE_LOG set, appends {name, usage} as a JSON line there for a running cost total.
 */
import fs from "node:fs";
import path from "node:path";
import { loadEnv } from "./env.mjs";

loadEnv();
const args = process.argv.slice(2);
const transparent = args.includes("--transparent");
const [name, promptFile] = args.filter((a) => !a.startsWith("--"));
if (!name || !promptFile) throw new Error("Usage: gen-welcome-art.mjs <name> <prompt-file> [--transparent]");

const body = {
  model: process.env.IMAGE_MODEL || "gpt-image-2",
  prompt: fs.readFileSync(promptFile, "utf8").trim(),
  size: "1024x1536",
  quality: "medium",
  output_format: "png",
  ...(transparent ? { background: "transparent" } : {}),
};
const res = await fetch("https://api.openai.com/v1/images/generations", {
  method: "POST",
  headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const json = await res.json();
if (!res.ok) {
  console.error(`FAILED ${name} (${res.status}): ${json.error?.message}`);
  process.exit(1);
}
const out = path.join("design/concepts/welcome", `${name}.png`);
fs.writeFileSync(out, Buffer.from(json.data[0].b64_json, "base64"));
console.log(`saved ${out} usage=${JSON.stringify(json.usage ?? null)}`);
if (process.env.USAGE_LOG) fs.appendFileSync(process.env.USAGE_LOG, JSON.stringify({ name, usage: json.usage ?? null }) + "\n");
