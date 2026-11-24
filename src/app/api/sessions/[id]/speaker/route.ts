import { after } from "next/server";
import { chooseSpeaker } from "@/lib/analysis/upload";
import { isAuthorized, unauthorized } from "@/lib/auth";
import { asCurrentUser } from "@/lib/user-context";

/** The user says which voice in an uploaded recording is theirs: JSON { speaker }. */
export async function POST(request: Request, ctx: RouteContext<"/api/sessions/[id]/speaker">) {
  if (!isAuthorized(request)) return unauthorized();
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as { speaker?: string } | null;
  const run = body?.speaker ? chooseSpeaker(id, body.speaker) : null;
  if (!run) return Response.json({ error: "This recording isn't waiting for a speaker choice, or that speaker doesn't exist." }, { status: 400 });
  after(asCurrentUser(run));
  return Response.json({ ok: true }, { status: 202 });
}
