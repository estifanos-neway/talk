import { requestUserId, unauthorized } from "@/lib/auth";
import { setLessonStatus } from "@/lib/db";

/** Mark a lesson done or not: JSON { sessionId, lessonIndex, status: "done" | "todo" }. */
export async function POST(request: Request) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const body = (await request.json().catch(() => null)) as { sessionId?: string; lessonIndex?: number; status?: string } | null;
  if (!body?.sessionId || typeof body.lessonIndex !== "number" || (body.status !== "done" && body.status !== "todo")) {
    return Response.json({ error: "Send sessionId, lessonIndex and status ('done' or 'todo')." }, { status: 400 });
  }
  await setLessonStatus(userId, body.sessionId, body.lessonIndex, body.status);
  return Response.json({ ok: true });
}
