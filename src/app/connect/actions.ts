"use server";

import { revalidatePath } from "next/cache";
import { createApiToken, createInvite, multiUser, revokeApiToken, signupMode } from "@/lib/accounts";
import { currentAccount } from "@/lib/user-context";

/** A new desktop app key for the signed-in account. The key is returned once and never shown again. */
export async function createKeyAction(label: string): Promise<{ token: string } | null> {
  if (!multiUser()) return null;
  const { token } = createApiToken(currentAccount().id, String(label || "Desktop app"));
  revalidatePath("/connect");
  return { token };
}

export async function revokeKeyAction(id: string) {
  if (!multiUser()) return;
  revokeApiToken(currentAccount().id, String(id));
  revalidatePath("/connect");
}

/** An invite code from the signed-in account, when sign-up is by invite. */
export async function createInviteAction(): Promise<string | null> {
  if (signupMode() !== "invite") return null;
  return createInvite(currentAccount().id);
}
