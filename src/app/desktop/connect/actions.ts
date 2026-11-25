"use server";

import { redirect } from "next/navigation";
import { issueDesktopCode, validPort, validState } from "@/lib/desktop-link";
import { currentAccount } from "@/lib/user-context";

/** The signed-in user said yes: send the browser back to the app on this computer with a one-time code. */
export async function connectDesktop(form: FormData) {
  const port = form.get("port");
  const state = form.get("state");
  if (!validPort(port) || !validState(state)) redirect("/connect");
  const code = issueDesktopCode(currentAccount().id);
  redirect(`http://127.0.0.1:${port}/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(String(state))}`);
}
