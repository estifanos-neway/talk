import { Suspense } from "react";
import Link from "next/link";
import { Artwork, PrimaryLink, SecondaryLink } from "@/components/gallery";
import { LevelScale } from "@/components/level-scale";
import { Icons, NextStep, RowLink } from "@/components/next-step";
import { getLessonStatuses, listDrills, listSessions } from "@/lib/db";
import { levelFor, type LevelCode } from "@/lib/levels";
import { momentsFor } from "@/lib/moments";
import { hasPendingAudio } from "@/lib/pending-audio";
import { buildProfile } from "@/lib/profile";
import { getPathView } from "@/lib/curriculum/service";

export default function TodayPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Today />
    </Suspense>
  );
}

const SOURCE_ICON = { meeting: Icons.meeting, practice: Icons.mic, dictation: Icons.pen } as const;

async function Today() {
  const [sessions, drills, statuses] = await Promise.all([listSessions(), listDrills(), getLessonStatuses()]);
  const profile = buildProfile(sessions, drills, statuses);
  const pending = sessions.find((s) => s.status === "processing" || (s.status === "needs_speaker" && hasPendingAudio(s.id)));

  if (profile.sessionCount === 0) return <Welcome pendingId={pending?.id} pendingNeedsYou={pending?.status === "needs_speaker"} />;

  const level = levelFor(profile.level);
  const latest = sessions.find((s) => s.status === "done" && s.report);
  const latestMoments = latest?.report ? momentsFor(latest.report).length : 0;
  const next = profile.nextLesson;
  const current = (await getPathView()).chapters.find((c) => c.state === "current");

  const title = (
    <div>
      <h1 className="serif text-[clamp(48px,13vw,64px)] italic lg:text-[96px]">
        {level?.band ?? "Finding your"}
        <span className="-mt-1 block font-sans text-[0.5em] font-normal tracking-[-0.035em] text-muted not-italic">{level ? "speaker" : "level"}</span>
      </h1>
    </div>
  );

  const actions = (
    <div className="flex flex-col gap-1">
      <NextStep href="/path" action="Practise next" detail={current ? current.title : next ? next.lesson.title : "Talk for two minutes about anything"} />
      {pending ? (
        <RowLink
          href={`/sessions/${pending.id}`}
          icon={pending.status === "needs_speaker" ? Icons.meeting : <span className="h-2 w-2 animate-pulse rounded-full bg-olive" />}
          title={pending.topic ?? "New recording"}
          detail={pending.status === "needs_speaker" ? "Pick your voice to finish" : "Listening to it now…"}
        />
      ) : (
        latest && (
          <RowLink
            href={`/sessions/${latest.id}`}
            icon={SOURCE_ICON[latest.source]}
            title={latest.topic ?? "Your latest recording"}
            detail={latestMoments ? `${latestMoments} moment${latestMoments === 1 ? "" : "s"} to revisit` : "Nothing to fix"}
          />
        )
      )}
    </div>
  );

  return (
    <div className="screen flex flex-col justify-between gap-6 pt-2 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(260px,360px)] lg:gap-16 lg:pt-4">
      {/* Phone: title, then scale beside a slim painting, then the actions. Desktop: three columns. */}
      <div className="contents lg:flex lg:flex-col lg:justify-between">
        {title}
        <div className="hidden lg:block">{actions}</div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_76px] items-stretch gap-4 lg:contents">
        <div className="flex flex-col justify-center lg:self-stretch lg:py-4">
          <LevelScale current={(level?.code as LevelCode) ?? null} />
        </div>
        <Artwork className="h-full min-h-[216px] lg:h-auto lg:min-h-0" sizes="(min-width: 1024px) 360px, 76px" priority position="40% 50%" />
      </div>
      <div className="lg:hidden">{actions}</div>
    </div>
  );
}

/** First visit: no recordings yet. */
function Welcome({ pendingId, pendingNeedsYou }: { pendingId?: string; pendingNeedsYou: boolean }) {
  return (
    <section className="screen grid grid-cols-[1fr_96px] items-stretch gap-6 pt-2 lg:grid-cols-[1fr_420px] lg:gap-16 lg:pt-4">
      <div className="flex flex-col justify-between gap-8">
        <h1 className="serif text-[clamp(48px,12vw,64px)] italic lg:text-[104px]">
          Find your
          <br />
          clearer voice.
        </h1>
        <div>
          <p className="mb-6 text-[17px] text-muted lg:text-[19px]">Learn from how you speak.</p>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <PrimaryLink href="/practice">Get started</PrimaryLink>
            <SecondaryLink href="/connect">Connect your meetings</SecondaryLink>
          </div>
          {pendingId && (
            <Link href={`/sessions/${pendingId}`} className="mt-5 block text-[15px] text-muted underline underline-offset-4">
              {pendingNeedsYou ? "A recording needs you: pick your voice" : "Listening to your first recording…"}
            </Link>
          )}
        </div>
      </div>
      <Artwork className="h-full min-h-[300px]" sizes="(min-width: 1024px) 420px, 96px" priority position="35% 50%" />
    </section>
  );
}
