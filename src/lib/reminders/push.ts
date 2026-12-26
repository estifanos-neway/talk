import "server-only";
import webpush from "web-push";
import { CONTACT_EMAIL } from "../legal/site";
import type { PushSubscriptionRow } from "../db";

/**
 * Web Push: a notification on the learner's phone or computer, through their browser maker's push service.
 * Needs VAPID keys (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY; make them once with `npx web-push generate-vapid-keys`).
 * Without them, notifications aren't offered and reminders go by email. See docs/reminders.md.
 */
export function vapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY ? process.env.VAPID_PUBLIC_KEY : null;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Opened when the notification is tapped. */
  url: string;
  /** Notifications with the same tag replace each other, so there is never a pile. */
  tag: string;
}

export type PushResult = "sent" | "gone" | "failed";

/** Sends one notification to one browser. "gone": the browser unsubscribed, so its row should be deleted. */
export async function sendPush(sub: PushSubscriptionRow, msg: PushMessage): Promise<PushResult> {
  const publicKey = vapidPublicKey();
  if (!publicKey) return "failed";
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(msg), {
      vapidDetails: { subject: process.env.VAPID_SUBJECT || `mailto:${CONTACT_EMAIL}`, publicKey, privateKey: process.env.VAPID_PRIVATE_KEY! },
      // A reminder that can't be delivered within a few hours is no use any more.
      TTL: 4 * 3600,
      urgency: "normal",
      topic: msg.tag,
    });
    return "sent";
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error(`[reminder] push service refused a notification: ${status ?? (err instanceof Error ? err.message : err)}`);
    return "failed";
  }
}
