import { Suspense } from "react";
import { IssuesBoard } from "@/components/issues-board";
import { getIssuesView } from "@/lib/curriculum/service";

/** What's holding you back: the top issues across all recordings, each in the user's own words and voice. */
export default function IssuesPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Issues />
    </Suspense>
  );
}

async function Issues() {
  return <IssuesBoard view={await getIssuesView()} />;
}
