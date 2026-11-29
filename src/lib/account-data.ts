import "server-only";
import { billingEnabled, cancelBilling } from "./billing";
import { deleteUserData, exportUserData } from "./db";
import { deleteUserAudio, listUserAudio, store, userPrefix } from "./storage";
import { POLICY_VERSION } from "./legal/site";
import { RETENTION, days, hours } from "./legal/retention";
import { BUILT_IN_USER_ID } from "./user";
import { zip, type ZipEntry } from "./zip";

/**
 * "Download my data" and "Delete my account" (Linear TAL-14). The privacy policy promises both; the account page
 * (src/app/account) offers them. Both act on one person only: every query is by user id, and audio is one prefix.
 */

const README = () => `Your data from Talk
====================

talk-data.json   Everything Talk keeps about you, as JSON:
                 your account, what you agreed to and when, your recordings (with their transcripts, scores and
                 feedback), practice attempts, chapter takes, your path, the evidence behind your level, your
                 voice fingerprint, connected computers, minutes used and recent sign-ins.
audio/           The short clips of your own voice, by recording (clips/<recording id>/<n>.mp3).

Full recordings are not included: Talk deletes them once they are analysed, within ${hours(RETENTION.fullAudioHours)} at most.
Clips are kept for ${days(RETENTION.voiceClipDays)} and transcripts and scores for ${days(RETENTION.transcriptDays)}, unless you marked a recording Keep.

Made ${new Date().toISOString()} under the privacy policy of ${POLICY_VERSION}.
`;

/** The person's whole export as one ZIP file. */
export async function buildExport(userId: string): Promise<{ filename: string; body: Uint8Array }> {
  const data = await exportUserData(userId);
  const entries: ZipEntry[] = [
    { name: "README.txt", data: README() },
    { name: "talk-data.json", data: JSON.stringify({ exportedAt: new Date().toISOString(), policyVersion: POLICY_VERSION, ...data }, null, 2) },
  ];
  const prefix = userPrefix(userId);
  for (const obj of await listUserAudio(userId)) {
    if (!obj.key.endsWith(".mp3")) continue; // waiting uploads (raw audio, gone within a day) stay out
    const file = await store().get(obj.key);
    if (file) entries.push({ name: `audio/${obj.key.slice(prefix.length)}`, data: new Uint8Array(file.body), date: obj.lastModified });
  }
  return { filename: `talk-data-${new Date().toISOString().slice(0, 10)}.zip`, body: zip(entries) };
}

/** The word the person types to confirm deleting their account. */
export const CONFIRM_WORD = "delete";

export class CannotDelete extends Error {}

/**
 * Deletes the person for good: their audio first (one prefix), then their user row, which takes every row that holds
 * their data with it. Audio goes first so a failure never leaves audio behind without an owner; trying again
 * finishes the job. The built-in user (data from before accounts) can't be deleted this way.
 */
export async function deleteAccount(userId: string): Promise<{ audioFiles: number }> {
  if (userId === BUILT_IN_USER_ID) throw new CannotDelete("The built-in user can't be deleted from the site.");
  // Stop any Pro subscription first, so a deleted account is never charged again (src/lib/billing).
  if (billingEnabled()) {
    try {
      await cancelBilling(userId);
    } catch (err) {
      console.error("[billing] cancel before delete:", err);
      throw new CannotDelete("We couldn't stop your Pro subscription just now, so nothing was deleted. Please try again in a minute.");
    }
  }
  const audioFiles = await deleteUserAudio(userId);
  await deleteUserData(userId);
  return { audioFiles };
}
