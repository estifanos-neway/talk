import { isAuthorized, unauthorized } from "@/lib/auth";
import { chapterStep, finishChapter, saveChapterStep } from "@/lib/curriculum/service";

/**
 * Marks a chapter step done: JSON { step, result? }. On the checkpoint it doesn't save anything (the attempt route
 * does that on a real pass); it finishes the chapter and returns what's next on the path.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/chapters/[id]/steps">) {
  if (!isAuthorized(request)) return unauthorized();
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as { step?: unknown; result?: unknown } | null;
  const index = Number(body?.step);
  if (!Number.isInteger(index)) return Response.json({ error: "Send 'step'." }, { status: 400 });
  const found = await chapterStep(id, index);
  if (!found) return Response.json({ error: "No such step." }, { status: 404 });

  if (found.step.checkpoint) return Response.json(await finishChapter(id));

  const raw = body?.result && typeof body.result === "object" ? (body.result as Record<string, unknown>) : {};
  // Keep only small, known fields; never let the browser set checkpointPassed.
  const result = { ok: Boolean(raw.ok), tries: Math.min(99, Number(raw.tries) || 1) };
  saveChapterStep(id, index, result);
  return Response.json({ saved: true });
}
