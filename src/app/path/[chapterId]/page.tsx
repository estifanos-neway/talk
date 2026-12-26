import { Suspense } from "react";
import Link from "next/link";
import { notFound, unstable_rethrow } from "next/navigation";
import { ChapterPlayer } from "@/components/chapter-player";
import { chapterToMake, freeStop, getChapterPlayer, type ChapterPlayerView } from "@/lib/curriculum/service";
import { currentUserId } from "@/lib/current-user";
import { PAUSED } from "@/lib/jobs/errors";
import { noteIfOutage } from "@/lib/limits/alerts";
import { unscoredNow } from "@/lib/limits";
import { scoringBack, whyUnscored, type Unscored } from "@/lib/limits/words";

export default function ChapterPage({ params }: PageProps<"/path/[chapterId]">) {
  return (
    <Suspense fallback={<Preparing />}>
      <Chapter params={params} />
    </Suspense>
  );
}

async function Chapter({ params }: { params: PageProps<"/path/[chapterId]">["params"] }) {
  const { chapterId } = await params;
  let view: ChapterPlayerView | null = null;
  let waits: Parameters<typeof WaitsForMinutes>[0] | null = null;
  try {
    const userId = await currentUserId();
    const id = decodeURIComponent(chapterId);
    const unscored = await unscoredNow(userId);
    const waiting = unscored && (await chapterToMake(userId, id));
    if (waiting) waits = { title: waiting.title, unscored, stop: await freeStop(userId, id) };
    else view = await getChapterPlayer(userId, id);
    if (view) view.unscored = unscored;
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
  if (waits) return <WaitsForMinutes {...waits} />;
  if (!view) notFound();
  return <ChapterPlayer view={view} />;
}

/** A lesson that isn't made yet, while the learner's minutes are used: what they can practise instead. */
function WaitsForMinutes({ title, unscored, stop }: { title: string; unscored: Unscored; stop: Awaited<ReturnType<typeof freeStop>> }) {
  return (
    <div className="screen flex flex-col justify-center gap-4">
      <p className="text-[13px] font-semibold tracking-[0.12em] text-olive uppercase">{scoringBack(unscored).replace(/\.$/, "")}</p>
      <h1 className="serif text-[clamp(30px,8.5vw,40px)] italic lg:text-[56px]">This one waits.</h1>
      <p className="max-w-[40ch] text-muted">
        “{title}” still has to be made from your recordings. {whyUnscored(unscored)}.
        {stop ? " Until then you can practise something else, without a score." : ""}
      </p>
      {stop && (
        <Link href={stop.href} className="mt-2 flex min-h-[52px] items-center justify-center rounded-[10px] bg-ink px-5 text-center text-[17px] font-medium text-white hover:bg-[#41413e] lg:max-w-[460px]">
          {stop.title}, about {stop.minutes} min
        </Link>
      )}
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
        <Link href="/path" className="underline underline-offset-[5px]">
          Back to your path
        </Link>
        <Link href="/pricing" className="underline underline-offset-[5px]">
          See plans
        </Link>
      </div>
    </div>
  );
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
