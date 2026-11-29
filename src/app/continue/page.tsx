import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentUserId } from "@/lib/current-user";
import { continueTarget } from "@/lib/curriculum/continue";
import { getPathView } from "@/lib/curriculum/service";

export const metadata = { title: "Continue: Talk" };

/**
 * Where a reminder opens: straight into the next stop on the path, the same place as Today's Continue. Worked out
 * when it's tapped, not when it was sent, so it is right even if the path moved on since.
 */
export default function ContinuePage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Continue />
    </Suspense>
  );
}

async function Continue(): Promise<never> {
  const userId = await currentUserId();
  redirect(continueTarget(await getPathView(userId)).href);
}
