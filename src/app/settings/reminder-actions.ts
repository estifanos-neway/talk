"use server";

import { currentUserId } from "@/lib/current-user";
import { deletePushSubscription, savePushSubscription, type ReminderChannel } from "@/lib/db";
import { getReminderSettings, setReminder, type ReminderSettings } from "@/lib/reminders/service";

/** Turns the daily reminder on or off, or changes its time or way. Returns the saved settings, or what went wrong. */
export async function updateReminder(r: { enabled: boolean; minuteOfDay: number; channel: ReminderChannel }): Promise<{ ok: true; settings: ReminderSettings } | { ok: false; error: string }> {
  const userId = await currentUserId();
  try {
    await setReminder(userId, { enabled: Boolean(r.enabled), minuteOfDay: Number(r.minuteOfDay), channel: r.channel });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Couldn't save that. Try again." };
  }
  return { ok: true, settings: await getReminderSettings(userId) };
}

/** Remembers this browser for notifications (its push subscription). */
export async function rememberDevice(sub: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }): Promise<boolean> {
  const userId = await currentUserId();
  const { endpoint, keys } = sub ?? {};
  if (typeof endpoint !== "string" || !/^https:\/\//.test(endpoint) || endpoint.length > 1000) return false;
  if (typeof keys?.p256dh !== "string" || typeof keys?.auth !== "string" || keys.p256dh.length > 200 || keys.auth.length > 100) return false;
  await savePushSubscription(userId, { endpoint, p256dh: keys.p256dh, auth: keys.auth });
  return true;
}

export async function forgetDevice(endpoint: string) {
  const userId = await currentUserId();
  if (typeof endpoint === "string") await deletePushSubscription(userId, endpoint);
}
