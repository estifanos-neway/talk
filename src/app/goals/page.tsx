import { Suspense } from "react";
import { GoalsBoard } from "@/components/goals-board";
import { getGoalsView } from "@/lib/curriculum/service";

/** Goals and focus: what the user wants from Talk, in their own words, and what Talk takes from it. */
export default function GoalsPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Goals />
    </Suspense>
  );
}

async function Goals() {
  const view = await getGoalsView();
  return <GoalsBoard view={view} />;
}
