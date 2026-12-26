import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "./accounts/auth";
import { userIdFromHeaders } from "./auth";
import { safeNext } from "./accounts/safe-next";
import { PATH_HEADER } from "./path-header";
import { cameBack } from "./reminders/service";

/**
 * Whose data this request reads and writes: the signed-in person (or guest). Pages that call it send signed-out
 * visitors to the sign-in page. Awaiting it also marks the request as dynamic, so pages never bake in someone's data.
 * Background work (the worker) can't call this: the job carries the user id from the request instead.
 */
export async function currentUserId(): Promise<string> {
  const id = await resolve();
  if (!id) {
    // Back to the page they opened once signed in (an ended session on a deep link, e.g. the desktop app's Connect).
    const back = safeNext((await headers()).get(PATH_HEADER));
    redirect(back === "/" ? "/login" : `/login?next=${encodeURIComponent(back)}`);
  }
  return id;
}

/** The same, without the redirect: null when nobody is signed in. */
export async function maybeUserId(): Promise<string | null> {
  return resolve();
}

const resolve = cache(async (): Promise<string | null> => {
  await connection();
  const id = await userIdFromHeaders(await headers());
  if (id) await cameBack(id).catch((err) => console.error("[reminder] visit not noted:", (err as Error).message));
  return id;
});

/** The signed-in person's account details for display (email, guest or not), or null. */
export const currentAccount = cache(async () => {
  await connection();
  const session = await auth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const u = session.user as typeof session.user & { isAnonymous?: boolean | null };
  return { id: u.id, email: u.email, name: u.name, isGuest: Boolean(u.isAnonymous) };
});
