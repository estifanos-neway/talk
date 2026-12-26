import { sendEmail } from "@/lib/accounts/email";
import { sendWaitingFeedback } from "@/lib/reminders/feedback";
import { runReminders } from "@/lib/reminders/service";
import { standInRefusal, standInsOn } from "@/lib/standins/guard";

/**
 * End-to-end tests only (TALK_STANDINS=1 on a local test stack; a 404 everywhere else): runs the daily reminders now,
 * the same run the worker makes every 5 minutes, at the test clock's time. Returns what happened per learner.
 */
export async function POST() {
  if (!standInsOn() || standInRefusal()) return new Response("Not found", { status: 404 });
  await sendWaitingFeedback(new Date(), sendEmail);
  return Response.json(await runReminders(new Date()));
}
