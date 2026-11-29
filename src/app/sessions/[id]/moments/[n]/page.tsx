import { Suspense } from "react";
import { notFound } from "next/navigation";
import { MomentPractice } from "@/components/moment-practice";
import { getSession } from "@/lib/db";
import { momentsFor } from "@/lib/moments";
import { currentUserId } from "@/lib/current-user";

export default function MomentPage({ params, searchParams }: PageProps<"/sessions/[id]/moments/[n]">) {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <Practice params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Practice({ params, searchParams }: Pick<PageProps<"/sessions/[id]/moments/[n]">, "params" | "searchParams">) {
  const { id, n } = await params;
  // Opened from "Quick fixes" on the path: "Next" goes to the next quick fix, wherever it is.
  const fromQuick = (await searchParams).from === "quick";
  const userId = await currentUserId();
  const session = await getSession(userId, id);
  if (!session?.report) notFound();
  const moments = momentsFor(session.report);
  const moment = moments.find((m) => m.index === Number(n));
  if (!moment) notFound();
  const next = moments.find((m) => m.index > moment.index);
  const title = session.topic ?? "Recording";

  return (
    <div>
      <MomentPractice
        key={moment.index}
        sessionId={id}
        sessionTitle={title}
        moment={moment}
        position={`${moments.indexOf(moment) + 1} of ${moments.length}`}
        nextHref={fromQuick ? "/path/quick" : next ? `/sessions/${id}/moments/${next.index}` : null}
        clipSrc={session.report.clips?.[moment.index] ? `/api/sessions/${id}/clips/${moment.index}` : null}
      />
    </div>
  );
}
