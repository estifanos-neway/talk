// Manual check of exercise quality on the test recordings (calls OpenAI, a few cents):
//   npx vitest run -c scripts/dev/vitest.config.mts preview-content

import { it } from "vitest";
import fs from "node:fs";
import postgres from "postgres";
import { extractObservations } from "../../src/lib/curriculum/evidence";
import { buildModel, NO_PREFERENCES } from "../../src/lib/curriculum/model";
import { buildPlan } from "../../src/lib/curriculum/planner";
import { buildChapterContent } from "../../src/lib/curriculum/content";
import { createOpenAIModel } from "../../src/lib/llm/openai";

for (const line of fs.readFileSync(".env.local", "utf8").split("\n")) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2]; }

it("content", async () => {
  // The test database (the test server's DATABASE_URL).
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const rows = await sql<{ id: string; created_at: Date; source: string; topic: string | null; report: never }[]>`select * from sessions where status='done' and report is not null`;
  await sql.end();
  const reports = new Map(rows.map((r) => [r.id, r.report]));
  const obs = rows.flatMap((r) => extractObservations({ id: r.id, createdAt: r.created_at.toISOString(), source: r.source as "meeting", topic: r.topic, report: r.report }));
  const model = buildModel(obs, NO_PREFERENCES, new Date());
  const plan = buildPlan(model, null, {}, "first", new Date());
  const llm = createOpenAIModel();
  for (const ch of plan.chapters.slice(1)) {
    const state = model.states.find((s) => s.skill.id === ch.skill)!;
    try {
      const c = await buildChapterContent(ch, state, { model: llm, report: async (id) => reports.get(id) ?? null, context: "product team working on a user onboarding flow" });
      console.log("OK", ch.skill, JSON.stringify(c, null, 1));
    } catch (e) { console.log("FAIL", ch.skill, e); }
  }
}, 300000);
