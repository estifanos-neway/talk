import "server-only";
import type { Email } from "../accounts/email";
import { getSignupSource, putReopenNote, takeReopenNotes } from "../db";
import { encodeSource } from "../signup-source";
import { overview, providerMonthSpent } from "./index";

/**
 * "Email me when it's open": free recordings pause when a provider's month is spent (docs/limits.md), and someone who
 * arrives then can leave an address. They get one email when free recordings work again, and the address is deleted
 * as it is sent. The worker calls sendReopenNotes with its clean-up, every 10 minutes.
 */

/** A few per run, so a long list neither uses up the day's emails (sign-ups need them) nor all comes back at once. */
const PER_RUN = 5;

export function reopenEmail(to: string, siteUrl: string, label: string | null): Email {
  return {
    to,
    subject: "Talk is open again",
    text: "You asked us to tell you when free recordings are back. They are.\n\nTalk for a minute, and hear what to fix.",
    link: { label: "Start talking", url: `${siteUrl}/${label ? `?${label}` : ""}` },
  };
}

/** Sends the next few notes when free recordings are open. Returns how many went out. */
export async function sendReopenNotes(send: (email: Email) => Promise<void>, siteUrl: string, now = new Date()): Promise<number> {
  if (providerMonthSpent(await overview(now, true))) return 0;
  let sent = 0;
  // Taken (deleted) before sending, so nobody gets it twice; put back when the email service refuses.
  for (const note of await takeReopenNotes(PER_RUN)) {
    try {
      const from = await getSignupSource(note.userId);
      await send(reopenEmail(note.email, siteUrl, from ? encodeSource(from) : null));
      sent++;
    } catch (err) {
      console.error("[reopen] not sent, kept for the next run:", (err as Error).message);
      await putReopenNote(note.userId, note.email);
    }
  }
  return sent;
}
