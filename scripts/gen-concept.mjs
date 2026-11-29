#!/usr/bin/env node
/**
 * Generates a design concept image with OpenAI's image model, using reference images for style.
 *   node scripts/gen-concept.mjs <output-name> <prompt-file> [reference.png ...]
 * Saves design/concepts/<output-name>.png. Prompts are kept next to the images for provenance.
 */
import fs from "node:fs";
import path from "node:path";
import { loadEnv } from "./env.mjs";

loadEnv();
const [name, promptFile, ...refs] = process.argv.slice(2);
if (!name || !promptFile) throw new Error("Usage: gen-concept.mjs <name> <prompt-file> [refs...]");
const prompt = fs.readFileSync(promptFile, "utf8");
const model = process.env.IMAGE_MODEL || "gpt-image-2";

const body = new FormData();
body.append("model", model);
body.append("prompt", prompt);
body.append("size", process.env.IMAGE_SIZE || "1536x1024");
body.append("quality", "high");
for (const r of refs) body.append("image[]", new Blob([fs.readFileSync(r)], { type: "image/png" }), path.basename(r));

const res = await fetch(`https://api.openai.com/v1/images/${refs.length ? "edits" : "generations"}`, {
  method: "POST",
  headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
  body: refs.length ? body : JSON.stringify(Object.fromEntries(body)),
  ...(refs.length ? {} : { headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" } }),
});
const json = await res.json();
if (!res.ok) throw new Error(`Image generation failed (${res.status}): ${json.error?.message}`);
const out = path.join("design/concepts", `${name}.png`);
fs.writeFileSync(out, Buffer.from(json.data[0].b64_json, "base64"));
console.log(`saved ${out} (${model}${json.usage ? `, ${json.usage.total_tokens} tokens` : ""})`);
