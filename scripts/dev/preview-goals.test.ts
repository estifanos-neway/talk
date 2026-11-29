// Manual check of how goals map to skills (calls OpenAI, under a cent each): npx vitest run -c scripts/dev/vitest.config.mts preview-goals
import { it } from "vitest";
import fs from "node:fs";
import { proposeGoal } from "../../src/lib/curriculum/goals";
import { createOpenAIModel } from "../../src/lib/llm/openai";

for (const line of fs.readFileSync(".env.local", "utf8").split("\n")) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}

it("goals", async () => {
  const model = createOpenAIModel();
  for (const text of ["pitch my startup to investors", "explain machine learning to doctors", "small talk at conferences without freezing", "learn to code in Rust", "sound confident when I disagree with my manager"]) {
    console.log(JSON.stringify(await proposeGoal(model, text)));
  }
}, 120000);
