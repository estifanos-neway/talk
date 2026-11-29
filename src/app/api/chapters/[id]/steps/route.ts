import { after } from "next/server";
import { isAuthorized, unauthorized } from "@/lib/auth";
import { analyseKeptAttempt } from "@/lib/curriculum/attempt-analysis";
import { getChapterAttempt, keepChapterAttempt } from "@/lib/db";
import type { AttemptResult } from "@/lib/curriculum/judge";
import { chapterStep, finishChapter, saveChapterStep } from "@/lib/curriculum/service";
import { currentUserId } from "@/lib/current-user";

/**
 * Marks a chapter step done: JSON { step, result?, attemptId? }. A spoken step needs the id of the scored try the user
 * moved on with: that try is kept (it joins the learner model) and its score becomes the step's result. On the last
 * check this finishes the chapter, passed or with the kept score, and returns what's next on the path. Lessons on one
 * moment from a recording (id `moment~<recording>~<index>`) use the same route; finishing one marks the moment practised.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/chapters/[id]/steps">) {
  if (!isAuthorized(request)) return unauthorized();
  const userId = await currentUserId();
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as { step?: unknown; result?: unknown; attemptId?: unknown; quick?: unknown } | null;
  const index = Number(body?.step);
  if (!Number.isInteger(index)) return Response.json({ error: "Send 'step'." }, { status: 400 });
  const found = await chapterStep(userId, id, index);
  if (!found) return Response.json({ error: "No such step." }, { status: 404 });

  if (found.step.ui.type === "speak") {
    const attempt = typeof body?.attemptId === "string" ? await getChapterAttempt(userId, body.attemptId) : null;
    if (!attempt || attempt.chapterId !== id || attempt.stepIndex !== index) return Response.json({ error: "Record a try first." }, { status: 400 });
    await keepChapterAttempt(userId, attempt.id);
    // A kept free answer also counts for the user's other skills: analyse it after replying (an AI call, ~1-2 cents).
    if (attempt.speech && !attempt.report) after(() => analyseKeptAttempt(userId, attempt.id));
    const r = attempt.result as Partial<AttemptResult>;
    const kept = { ok: attempt.ok, attemptId: attempt.id, pills: r.pills ?? [], say: r.say ?? "", hits: r.hits ?? [], measure: r.measure };
    if (found.step.checkpoint) {
      await saveChapterStep(userId, id, index, { ...kept, checkpointPassed: attempt.ok, checkpointKept: !attempt.ok });
      return Response.json(await finishChapter(userId, id, { quick: body?.quick === true }));
    }
    await saveChapterStep(userId, id, index, kept);
    return Response.json({ saved: true });
  }

  const raw = body?.result && typeof body.result === "object" ? (body.result as Record<string, unknown>) : {};
  // Keep only small, known fields.
  await saveChapterStep(userId, id, index, { ok: Boolean(raw.ok), tries: Math.min(99, Number(raw.tries) || 1) });
  return Response.json({ saved: true });
}
