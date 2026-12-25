import { sendEmail } from "@/lib/accounts/email";
import { sendReopenNotes } from "@/lib/limits/reopen";
import { siteUrl } from "@/lib/reminders/service";
import { standInRefusal, standInsOn } from "@/lib/standins/guard";

/**
 * End-to-end tests only (TALK_STANDINS=1 on a local test stack; a 404 everywhere else): sends the "Talk is open again"
 * emails now, the same run the worker makes every 10 minutes, after looking at the month's spending afresh.
 */
export async function POST() {
  if (!standInsOn() || standInRefusal()) return new Response("Not found", { status: 404 });
  return Response.json({ sent: await sendReopenNotes(sendEmail, siteUrl()) });
}
