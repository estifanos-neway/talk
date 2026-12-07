"use server";

import { revalidatePath } from "next/cache";
import { deleteDesktopKey } from "@/lib/db";
import { currentUserId } from "@/lib/current-user";

/** Disconnects one computer: its key stops working at once. */
export async function revokeKeyAction(id: string) {
  await deleteDesktopKey(await currentUserId(), String(id));
  revalidatePath("/connect");
}
