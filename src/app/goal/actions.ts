"use server";

import { redirect } from "next/navigation";
import { currentUserId, maybeUserId } from "@/lib/current-user";
import { setGoal, setTimeZone } from "@/lib/goal/service";
import { safeNext } from "@/lib/accounts/safe-next";

/** Saves the daily goal from the picker, then goes back to where the learner came from (Today by default). */
export async function chooseGoal(form: FormData) {
  const userId = await currentUserId();
  await setGoal(userId, Number(form.get("minutes")));
  redirect(safeNext(String(form.get("next") ?? "/")));
}

/** The browser's time zone, so the goal's day ends at the learner's own midnight. Quietly does nothing when signed out. */
export async function saveTimeZone(tz: string): Promise<boolean> {
  const userId = await maybeUserId();
  if (!userId) return false;
  await setTimeZone(userId, tz);
  return true;
}
