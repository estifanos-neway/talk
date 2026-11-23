import { Suspense } from "react";
import { PrimaryLink } from "@/components/gallery";
import { AudioClip } from "@/components/audio-clip";
import { PathLevels } from "@/components/path-levels";
import { ProgressRing } from "@/components/progress-ring";
import { getPathView } from "@/lib/curriculum/service";

export default function PathPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Path />
    </Suspense>
  );
}

async function Path() {
  const view = await getPathView();
  const hasPath = view.chapters.length > 0 || Boolean(view.quick);

  return (
    <div className="screen flex flex-col gap-4 pt-1 lg:grid lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] lg:gap-[72px] lg:pt-2">
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <div className="flex flex-col items-start gap-2">
          <div className="flex w-full items-center justify-between gap-3">
            <h1 className="serif text-[clamp(42px,11.5vw,56px)] italic lg:text-[84px]">Your path.</h1>
            {view.progress && <ProgressRing {...view.progress} />}
          </div>
          {view.goal && (
            <span className="flex items-center gap-2 rounded-full bg-tint py-1.5 pr-3 pl-2 text-[14px]">
              <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]" aria-hidden>
                <circle cx="12" cy="12" r="8" />
                <circle cx="12" cy="12" r="3.5" />
              </svg>
              {view.goal}
            </span>
          )}
        </div>
        {hasPath ? (
          <PathLevels chapters={view.chapters} quick={view.quick} />
        ) : (
          <div className="flex flex-1 flex-col justify-center gap-5">
            <p className="max-w-[34ch] text-[18px] text-muted">
              {view.recordings === 0
                ? "Your path is built from how you speak. Record yourself or connect your meetings to start it."
                : "A few more recordings, on at least two different days, and your path will appear here."}
            </p>
            <PrimaryLink href="/practice">Talk for two minutes</PrimaryLink>
          </div>
        )}
      </div>

      {/* Desktop: the moment the current chapter comes from, in your own voice. */}
      <div className="hidden flex-col justify-center gap-5 lg:flex">
        {view.moment && (
          <div className="relative flex aspect-[4/3] items-end border-[10px] border-white bg-[url(/art/sky-and-fields.png)] bg-cover bg-[50%_60%] p-5 shadow-[0_1px_0_var(--line),0_18px_40px_-20px_rgba(0,0,0,0.4)]">
            <div className="flex w-full flex-col gap-3 rounded-[12px] bg-paper/95 p-4">
              {view.moment.context && <p className="line-clamp-2 text-[14px] text-muted">{view.moment.context}</p>}
              <p className="serif line-clamp-3 text-[22px] leading-[1.25] tracking-[-0.02em]">“{view.moment.said}”</p>
              {view.moment.clip && <AudioClip src={view.moment.clip} label="Hear yourself" compact />}
            </div>
          </div>
        )}
        {view.reason && <p className="text-[13px] text-muted">{view.reason}</p>}
      </div>
    </div>
  );
}
