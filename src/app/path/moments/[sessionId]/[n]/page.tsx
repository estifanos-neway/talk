import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ChapterPlayer } from "@/components/chapter-player";
import { getMomentPlayer } from "@/lib/curriculum/service";
import { currentUserId } from "@/lib/current-user";
import { unscoredNow } from "@/lib/limits";

/**
 * One moment from a recording, as a lesson in the same player as every stop on the path: from "Quick fixes"
 * (?from=quick, then it goes on to the next slip) or from "Practise this moment" in a recording.
 */
export default function MomentLessonPage({ params, searchParams }: PageProps<"/path/moments/[sessionId]/[n]">) {
  return (
    <Suspense fallback={<div className="screen-fixed" />}>
      <Lesson params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Lesson({ params, searchParams }: Pick<PageProps<"/path/moments/[sessionId]/[n]">, "params" | "searchParams">) {
  const { sessionId, n } = await params;
  const quick = (await searchParams).from === "quick";
  if (!/^\d+$/.test(n)) notFound();
  const userId = await currentUserId();
  const view = await getMomentPlayer(userId, decodeURIComponent(sessionId), Number(n), quick);
  if (!view) notFound();
  view.unscored = await unscoredNow(userId);
  return <ChapterPlayer key={view.id} view={view} />;
}
