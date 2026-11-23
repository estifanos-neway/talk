import { Suspense } from "react";
import { redirect } from "next/navigation";
import { nextQuickFix } from "@/lib/curriculum/service";

/** "Quick fixes" on the path: opens the next one-off slip to practise, then comes back here for the one after. */
export default function QuickFixesPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Next />
    </Suspense>
  );
}

async function Next() {
  const m = await nextQuickFix();
  return redirect(m ? `/sessions/${m.sessionId}/moments/${m.index}?from=quick` : "/path");
}
