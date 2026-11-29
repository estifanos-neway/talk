import { isAuthorized, unauthorized } from "@/lib/auth";
import { setLessonStatus } from "@/lib/db";
import { currentUserId } from "@/lib/current-user";

/** Mark a lesson done or not: JSON { sessionId, lessonIndex, status: "done" | "todo" }. */
export async function POST(request: Request) {
  if (!isAuthorized(request)) return unauthorized();
  const userId = await currentUserId();
  const body = (await request.json().catch(() => null)) as { sessionId?: string; lessonIndex?: number; status?: string } | null;
  if (!body?.sessionId || typeof body.lessonIndex !== "number" || (body.status !== "done" && body.status !== "todo")) {
    return Response.json({ error: "Send sessionId, lessonIndex and status ('done' or 'todo')." }, { status: 400 });
  }
  await setLessonStatus(userId, body.sessionId, body.lessonIndex, body.status);
  return Response.json({ ok: true });
}
