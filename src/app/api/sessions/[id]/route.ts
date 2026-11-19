import { isAuthorized, unauthorized } from "@/lib/auth";
import { getSession } from "@/lib/db";

/** Status of one session: { status: "processing" | "done" | "failed", error }. */
export async function GET(request: Request, ctx: RouteContext<"/api/sessions/[id]">) {
  if (!isAuthorized(request)) return unauthorized();
  const { id } = await ctx.params;
  const session = await getSession(id);
  if (!session) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ status: session.status, error: session.error });
}
