import { Suspense } from "react";
import { notFound } from "next/navigation";
import { MomentPractice } from "@/components/moment-practice";
import { BackLink } from "@/components/nav";
import { getSession } from "@/lib/db";
import { momentsFor } from "@/lib/moments";

export default function MomentPage({ params }: PageProps<"/sessions/[id]/moments/[n]">) {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <Practice params={params} />
    </Suspense>
  );
}

async function Practice({ params }: { params: PageProps<"/sessions/[id]/moments/[n]">["params"] }) {
  const { id, n } = await params;
  const session = await getSession(id);
  if (!session?.report) notFound();
  const moments = momentsFor(session.report);
  const moment = moments.find((m) => m.index === Number(n));
  if (!moment) notFound();
  const next = moments.find((m) => m.index > moment.index);
  const title = session.topic ?? "Recording";

  return (
    <div>
      <BackLink href={`/sessions/${id}?m=${moment.index}`} label={title} />
      <MomentPractice
        key={moment.index}
        sessionId={id}
        sessionTitle={title}
        moment={moment}
        position={`${moments.indexOf(moment) + 1} of ${moments.length}`}
        nextHref={next ? `/sessions/${id}/moments/${next.index}` : null}
        clipSrc={session.report.clips?.[moment.index] ? `/api/sessions/${id}/clips/${moment.index}` : null}
      />
    </div>
  );
}
