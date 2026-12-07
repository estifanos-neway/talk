import "server-only";
import { headers } from "next/headers";
import { currentAccount } from "../current-user";
import { meterFrom, minutesStatus } from "../limits";
import { MIN_USEFUL_SECONDS } from "../limits/config";

/**
 * For pages: is this person a guest, and have they used the guest minutes (the moment Talk asks for an account,
 * kindly, also on a return visit)? Signed-in people are never "out" here: their limits speak on the record screens.
 */
export async function guestStatus(userId: string): Promise<{ guest: boolean; out: boolean }> {
  const account = await currentAccount();
  if (!account?.isGuest || account.id !== userId) return { guest: false, out: false };
  const minutes = await minutesStatus(userId, new Date(), meterFrom(await headers())).catch(() => null);
  return { guest: true, out: Boolean(minutes && minutes.leftSec < MIN_USEFUL_SECONDS) };
}
