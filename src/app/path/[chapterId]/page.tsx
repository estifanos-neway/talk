import { Suspense } from "react";
import Link from "next/link";
import { notFound, unstable_rethrow } from "next/navigation";
import { ChapterPlayer } from "@/components/chapter-player";
import { getChapterPlayer, type ChapterPlayerView } from "@/lib/curriculum/service";
import { currentUserId } from "@/lib/current-user";
import { PAUSED } from "@/lib/jobs/errors";
import { noteIfOutage } from "@/lib/limits/alerts";

export default function ChapterPage({ params }: PageProps<"/path/[chapterId]">) {
  return (
    <Suspense fallback={<Preparing />}>
      <Chapter params={params} />
    </Suspense>
  );
}

async function Chapter({ params }: { params: PageProps<"/path/[chapterId]">["params"] }) {
  const { chapterId } = await params;
  let view: ChapterPlayerView | null;
  try {
    const userId = await currentUserId();
    view = await getChapterPlayer(userId, decodeURIComponent(chapterId));
  } catch (err) {
    unstable_rethrow(err);
    console.error("Couldn't prepare the chapter:", err);
    const paused = await noteIfOutage(err);
    return (
      <div className="screen flex flex-col justify-center gap-4">
        <h1 className="serif text-[clamp(30px,8.5vw,40px)] italic lg:text-[56px]">Not ready yet.</h1>
        <p className="max-w-[34ch] text-muted">{paused ? PAUSED.chapter : "This chapter\u2019s exercises couldn\u2019t be made just now. Try again in a minute."}</p>
        <Link href="/path" className="text-[15px] underline underline-offset-[5px]">
          Back to your path
        </Link>
      </div>
    );
  }
  if (!view) notFound();
  return <ChapterPlayer view={view} />;
}

/** The first visit makes the chapter's exercises from your recordings, which takes a few seconds. */
function Preparing() {
  return (
    <div className="screen-fixed flex flex-col">
      <div className="flex gap-[5px]" aria-hidden>
        {Array.from({ length: 6 }, (_, i) => (
          <i key={i} className="h-[5px] flex-1 animate-pulse rounded-[3px] bg-line" />
        ))}
      </div>
      <div className="flex flex-1 flex-col justify-center gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-[72px] lg:pt-9">
        <div className="flex flex-col justify-center gap-3">
          <h1 className="serif text-[clamp(30px,8.5vw,40px)] italic lg:text-[56px]">Getting it ready.</h1>
          <p className="text-[15px] text-muted" role="status">
            Building this chapter from your own recordings
          </p>
        </div>
        <div className="hidden rounded-[4px] bg-[url(/art/sky-and-fields.png)] bg-cover bg-[40%_50%] lg:block" aria-hidden />
      </div>
    </div>
  );
}
