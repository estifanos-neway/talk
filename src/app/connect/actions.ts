"use server";

import { revalidatePath } from "next/cache";
import { createDesktopKey } from "@/lib/accounts/desktop";
import { deleteDesktopKey } from "@/lib/db";
import { currentUserId } from "@/lib/current-user";

/** A new desktop app key for the signed-in account. The key is returned once and never shown again. */
export async function createKeyAction(label: string): Promise<{ token: string }> {
  const { token } = await createDesktopKey(await currentUserId(), String(label || "Desktop app").slice(0, 60));
  revalidatePath("/connect");
  return { token };
}

/** Disconnects one computer: its key stops working at once. */
export async function revokeKeyAction(id: string) {
  await deleteDesktopKey(await currentUserId(), String(id));
  revalidatePath("/connect");
}
