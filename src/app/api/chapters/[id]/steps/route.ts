import { requestUserId, unauthorized } from "@/lib/auth";
import { guardRate } from "@/lib/limits/rate";
import { enqueueKeptAttempt } from "@/lib/jobs/enqueue";
import { getChapterAttempt, keepChapterAttempt, listStepProgress } from "@/lib/db";
import type { AttemptResult } from "@/lib/curriculum/judge";
import { chapterStep, finishChapter, freeStop, isMomentId, saveChapterStep, type FinishView } from "@/lib/curriculum/service";
import { MOMENT_STEP_MINUTES, STEP_MINUTES } from "@/lib/curriculum/minutes";
import { unscoredNow } from "@/lib/limits";
import { creditStep, getGoalStatus, takeGoalCelebration } from "@/lib/goal/service";
import { currentAccount } from "@/lib/current-user";
import { takeInvite } from "@/lib/guest/invites";

/**
 * Marks a chapter step done: JSON { step, result?, attemptId? }. A spoken step needs the id of the scored try the user
 * moved on with: that try is kept (it joins the learner model) and its score becomes the step's result. On the last
 * check this finishes the chapter, passed or with the kept score, and returns what's next on the path. Lessons on one
 * moment from a recording (id `moment~<recording>~<index>`) use the same route; finishing one marks the moment practised.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/chapters/[id]/steps">) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const limited = await guardRate(request, "steps", userId);
  if (limited) return limited;
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as { step?: unknown; result?: unknown; attemptId?: unknown; quick?: unknown } | null;
  const index = Number(body?.step);
  if (!Number.isInteger(index)) return Response.json({ error: "Send 'step'." }, { status: 400 });
  const found = await chapterStep(userId, id, index);
  if (!found) return Response.json({ error: "No such step." }, { status: 404 });
  // Each finished step fills the daily goal by the minutes it's worth on the path (the same minutes the path shows).
  const credit = () => creditStep(userId, id, index, (isMomentId(id) ? MOMENT_STEP_MINUTES : STEP_MINUTES)[found.step.kind]);

  if (found.step.ui.type === "speak") {
    // Practised without a score because a limit stops scoring: counts for the goal, never for the learner model.
    if ((body?.result as { unscored?: unknown } | undefined)?.unscored === true && !body?.attemptId) {
      const unscored = await unscoredNow(userId);
      if (!unscored) return Response.json({ error: "Scoring is back. Say it once more to get a score.", scoring: true }, { status: 409 });
      if (found.step.checkpoint) {
        // A chapter's last check waits for a score, so the chapter stays open. A slip from a recording is done.
        await credit();
        const finish = await finishChapter(userId, id, { quick: body?.quick === true });
        const next = finish.continueTo ? null : await freeStop(userId, id);
        return Response.json(await withGoal(userId, { ...finish, next, unscored }));
      }
      // A score from before stays.
      if (!(await listStepProgress(userId, id)).some((s) => s.stepIndex === index)) await saveChapterStep(userId, id, index, { ok: true, unscored: true });
      await credit();
      return Response.json({ saved: true });
    }
    const attempt = typeof body?.attemptId === "string" ? await getChapterAttempt(userId, body.attemptId) : null;
    if (!attempt || attempt.chapterId !== id || attempt.stepIndex !== index) return Response.json({ error: "Record a try first." }, { status: 400 });
    await keepChapterAttempt(userId, attempt.id);
    // A kept free answer also counts for the user's other skills: the worker analyses it (an AI call, ~1-2 cents).
    // Missing it only costs a little evidence, so a queue problem never blocks the learner's step.
    if (attempt.speech && !attempt.report) await enqueueKeptAttempt(userId, attempt.id).catch((err) => console.error("Couldn't queue the kept answer:", err));
    const r = attempt.result as Partial<AttemptResult>;
    const kept = { ok: attempt.ok, attemptId: attempt.id, pills: r.pills ?? [], say: r.say ?? "", hits: r.hits ?? [], measure: r.measure };
    if (found.step.checkpoint) {
      await saveChapterStep(userId, id, index, { ...kept, checkpointPassed: attempt.ok, checkpointKept: !attempt.ok });
      await credit();
      return Response.json(await withInvite(userId, id, await withGoal(userId, await finishChapter(userId, id, { quick: body?.quick === true }))));
    }
    await saveChapterStep(userId, id, index, kept);
    await credit();
    return Response.json({ saved: true });
  }

  const raw = body?.result && typeof body.result === "object" ? (body.result as Record<string, unknown>) : {};
  // Keep only small, known fields.
  await saveChapterStep(userId, id, index, { ok: Boolean(raw.ok), tries: Math.min(99, Number(raw.tries) || 1) });
  await credit();
  return Response.json({ saved: true });
}

/** The ending also shows the daily goal: closing the ring the first time it's met today. Quick fixes that go straight on wait for their last slip. */
async function withGoal(userId: string, finish: FinishView): Promise<FinishView> {
  const status = await getGoalStatus(userId);
  const justMet = finish.continueTo ? false : await takeGoalCelebration(userId, status);
  return { ...finish, goal: { ...status, justMet } };
}

/**
 * A guest who just won something is invited to keep it: after their first full stop, then at most once a day after a
 * stop or the daily goal. Never for a single slip from a recording, and never while quick fixes go straight on.
 */
async function withInvite(userId: string, id: string, finish: FinishView): Promise<FinishView> {
  if (finish.continueTo) return finish;
  const stop = finish.finished && !isMomentId(id);
  const win = finish.goal?.justMet;
  if (!stop && !win) return finish;
  const account = await currentAccount().catch(() => null);
  const invite = await takeInvite(userId, Boolean(account?.isGuest && account.id === userId), stop ? "stop" : "win");
  return { ...finish, invite };
}
