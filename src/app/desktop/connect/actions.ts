"use server";

import { redirect } from "next/navigation";
import { issueDesktopCode, validPort, validState } from "@/lib/accounts/desktop";
import { currentAccount, currentUserId } from "@/lib/current-user";

/** The signed-in person said yes: send the browser back to the app on this computer with a one-time code. */
export async function connectDesktop(form: FormData) {
  const port = form.get("port");
  const state = form.get("state");
  if (!validPort(port) || !validState(state)) redirect("/connect");
  // Desktop keys belong to real accounts: a guest makes an account first (the page offers it).
  if ((await currentAccount())?.isGuest) redirect("/signup");
  const code = await issueDesktopCode(await currentUserId());
  redirect(`http://127.0.0.1:${port}/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`);
}
