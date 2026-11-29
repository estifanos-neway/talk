import { requestUserId, unauthorized } from "@/lib/auth";
import { minutesStatus, minutesView } from "@/lib/limits";
import { minutesLine, renewLine } from "@/lib/limits/words";

/**
 * The caller's speaking minutes: plan, used, left, top-ups and when new ones arrive, plus the sentences the site
 * shows. Used by the record screens and the desktop app.
 */
export async function GET(request: Request) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const view = minutesView(await minutesStatus(userId));
  return Response.json({ ...view, line: minutesLine(view), renewLine: renewLine(view) }, { headers: { "Cache-Control": "no-store" } });
}
