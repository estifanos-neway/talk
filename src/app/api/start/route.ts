import { requestUserId, unauthorized } from "@/lib/auth";
import { currentAccount } from "@/lib/current-user";
import { guardRate } from "@/lib/limits/rate";
import { closeTip } from "@/lib/guest/invites";
import { addWarmUp, chooseReason, getStartState, markFixed, markStartDone, skipStart, startLevel, warmUpStatus } from "@/lib/onboarding/service";

/**
 * "Getting to know you" (src/lib/onboarding). GET: where the learner is ({ state, status, level }), polled while
 * Talk listens to the warm-up. POST JSON { action }: "reason" { reason, own? }, "warm-up" { sessionId }, "fixed", "done",
 * "skip" (out of all the steps), and "close-tip" (the meetings tip on the path). Nothing here is paid: recordings and tries use their own routes.
 */
export async function GET(request: Request) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const state = await getStartState(userId);
  const status = await warmUpStatus(userId, state);
  const level = status.kind === "fix" || status.kind === "level" || state.fixed ? await startLevel(userId) : null;
  return Response.json({ state, status, level });
}

export async function POST(request: Request) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const limited = await guardRate(request, "steps", userId);
  if (limited) return limited;
  const body = (await request.json().catch(() => null)) as { action?: unknown; reason?: unknown; own?: unknown; sessionId?: unknown } | null;
  switch (body?.action) {
    case "reason":
      return (await chooseReason(userId, body.reason, body.own)) ? Response.json({ ok: true }) : Response.json({ error: "Pick one of the reasons." }, { status: 400 });
    case "warm-up":
      return typeof body.sessionId === "string" && (await addWarmUp(userId, body.sessionId))
        ? Response.json({ ok: true })
        : Response.json({ error: "No such recording." }, { status: 404 });
    case "fixed":
      await markFixed(userId);
      return Response.json({ ok: true });
    case "done":
      await markStartDone(userId);
      return Response.json({ ok: true });
    case "skip":
      await skipStart(userId, Boolean((await currentAccount())?.isGuest));
      return Response.json({ ok: true });
    case "close-tip":
      await closeTip(userId);
      return Response.json({ ok: true });
    default:
      return Response.json({ error: "Unknown action." }, { status: 400 });
  }
}
