import { Suspense } from "react";
import { GoalsBoard } from "@/components/goals-board";
import { getGoalsView } from "@/lib/curriculum/service";
import { currentUserId } from "@/lib/current-user";

/** Goals and focus: what the user wants from Talk, in their own words, and what Talk takes from it. */
export default function GoalsPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Goals />
    </Suspense>
  );
}

async function Goals() {
  const userId = await currentUserId();
  const view = await getGoalsView(userId);
  return <GoalsBoard view={view} />;
}
