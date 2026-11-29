import { Suspense } from "react";
import { redirect } from "next/navigation";
import { momentHref, nextQuickFix } from "@/lib/curriculum/service";
import { currentUserId } from "@/lib/current-user";

/** "Quick fixes" on the path: opens the next one-off slip in the lesson player, which goes on to the one after. */
export default function QuickFixesPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Next />
    </Suspense>
  );
}

async function Next() {
  const userId = await currentUserId();
  const m = await nextQuickFix(userId);
  return redirect(m ? momentHref(m.sessionId, m.index, true) : "/path");
}
