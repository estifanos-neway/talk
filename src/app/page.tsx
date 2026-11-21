import { Suspense } from "react";
import Link from "next/link";
import { Artwork, PrimaryLink, SecondaryLink, TextLink } from "@/components/gallery";
import { LevelScale } from "@/components/level-scale";
import { formatDate } from "@/components/ui";
import { getLessonStatuses, listDrills, listSessions } from "@/lib/db";
import { levelFor, type LevelCode } from "@/lib/levels";
import { momentsFor } from "@/lib/moments";
import { buildProfile } from "@/lib/profile";

export default function TodayPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <Today />
    </Suspense>
  );
}

async function Today() {
  const [sessions, drills, statuses] = await Promise.all([listSessions(), listDrills(), getLessonStatuses()]);
  const profile = buildProfile(sessions, drills, statuses);
  const pending = sessions.find((s) => s.status === "processing" || s.status === "needs_speaker");

  if (profile.sessionCount === 0) return <Welcome pendingId={pending?.id} pendingNeedsYou={pending?.status === "needs_speaker"} />;

  const level = levelFor(profile.level);
  const latest = sessions.find((s) => s.status === "done" && s.report);
  const latestMoments = latest?.report ? momentsFor(latest.report).length : 0;
  const next = profile.nextLesson;

  return (
    <div className="flex flex-col gap-10">
      {pending && <PendingNotice id={pending.id} needsYou={pending.status === "needs_speaker"} />}

      <section>
        <p className="mb-2 text-[16px] text-muted">Speaking level</p>
        <h1 className="serif text-[clamp(56px,13vw,90px)] italic">
          {level?.band ?? "Finding your"}
          <span className="-mt-1 block font-sans text-[0.56em] font-normal tracking-[-0.035em] text-muted not-italic">
            {level ? "speaker" : "level"}
          </span>
        </h1>

        <div className="mt-8 grid grid-cols-[1fr_88px] items-start gap-5 sm:grid-cols-2 sm:gap-14">
          <LevelScale current={(level?.code as LevelCode) ?? null} />
          <Artwork className="h-[300px] sm:h-[460px] sm:-translate-y-24" sizes="(min-width: 640px) 520px, 88px" priority position="40% 50%" />
        </div>
      </section>

      <section className="flex flex-col gap-10 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-md">
          {level && (
            <>
              <p className="text-[23px] font-medium tracking-[-0.025em]">{level.canDo}</p>
              <p className="mt-1 mb-5 text-muted">{level.stretch}</p>
            </>
          )}
          <PrimaryLink href={next ? `/lessons/${next.sessionId}/${next.index}` : "/practice"}>Practise next</PrimaryLink>
          <p className="mt-3 text-[12px] text-muted">
            {next ? `Next: ${next.lesson.title}. ` : ""}
            {profile.sessionCount === 1 ? "Based on your latest recording." : `Based on your last ${Math.min(profile.sessionCount, 3)} recordings.`}
          </p>
        </div>

        {latest && (
          <div className="min-w-[280px] border-t border-line pt-4">
            <p className="text-[14px] text-muted">From your recordings</p>
            <p className="mt-1 text-[18px] font-medium">{latest.topic ?? "Your latest recording"}</p>
            <p className="mt-0.5 text-[14px] text-muted">
              {latestMoments ? `${latestMoments} moment${latestMoments === 1 ? "" : "s"} to revisit` : "Nothing to fix"} · {formatDate(latest.createdAt, false)}
            </p>
            <TextLink href={`/sessions/${latest.id}`}>Open the recording</TextLink>
          </div>
        )}
      </section>
    </div>
  );
}

function PendingNotice({ id, needsYou }: { id: string; needsYou: boolean }) {
  return (
    <Link href={`/sessions/${id}`} className="flex w-fit items-center gap-3 text-[15px] text-muted hover:text-ink">
      <span className={`h-2 w-2 rounded-full bg-olive ${needsYou ? "" : "animate-pulse"}`} aria-hidden />
      <span className="underline underline-offset-4">{needsYou ? "A recording needs you: pick your voice" : "Listening to a new recording…"}</span>
    </Link>
  );
}

/** First visit: no recordings yet. */
function Welcome({ pendingId, pendingNeedsYou }: { pendingId?: string; pendingNeedsYou: boolean }) {
  return (
    <section className="grid grid-cols-[1fr_110px] items-start gap-6 sm:grid-cols-[1fr_400px] sm:gap-14">
      <div>
        <h1 className="serif text-[clamp(52px,12vw,96px)] italic">
          Find your
          <br />
          clearer voice.
        </h1>
        <p className="mt-10 text-[17px] text-muted sm:mt-14">
          Learn from how you speak.
          <br />
          Talk listens to your meetings and practice, then shows you one small change at a time.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <PrimaryLink href="/practice">Get started</PrimaryLink>
          <SecondaryLink href="/connect">Connect your meetings</SecondaryLink>
        </div>
        {pendingId && (
          <div className="mt-6">
            <PendingNotice id={pendingId} needsYou={pendingNeedsYou} />
          </div>
        )}
      </div>
      <Artwork className="h-[340px] sm:h-[520px]" sizes="(min-width: 640px) 400px, 110px" priority position="35% 50%" />
    </section>
  );
}
