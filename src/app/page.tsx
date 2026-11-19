import { Suspense } from "react";
import Link from "next/link";
import { RecentList } from "@/components/recent-list";
import { ButtonLink, formatDate, GoalMeter, MomentCard, scoreClass, SectionTitle, toVoiceprintSkills } from "@/components/ui";
import { Voiceprint } from "@/components/voiceprint";
import { getLessonStatuses, listDrills, listSessions } from "@/lib/db";
import { buildProfile } from "@/lib/profile";

export default function TodayPage() {
  return (
    <Suspense fallback={<p className="py-20 text-center text-ink-soft">Loading your progress…</p>}>
      <Today />
    </Suspense>
  );
}

async function Today() {
  const [sessions, drills, statuses] = await Promise.all([listSessions(), listDrills(), getLessonStatuses()]);
  const profile = buildProfile(sessions, drills, statuses);
  const processing = sessions.filter((s) => s.status === "processing" || s.status === "needs_speaker");

  if (profile.sessionCount === 0) return <Welcome processingId={processing[0]?.id} />;

  const lessonFor = (key: string) => profile.lessons.find((l) => l.status === "todo" && l.lesson.skill === key);
  const vpSkills = toVoiceprintSkills(profile.skills, (key) => {
    const l = lessonFor(key);
    return l ? `Next lesson: ${l.lesson.title}` : undefined;
  });
  const next = profile.nextLesson;

  return (
    <div className="flex flex-col gap-10">
      {processing.length > 0 && (
        <Link href={`/sessions/${processing[0].id}`} className="flex items-center gap-3 rounded-full bg-paper px-4 py-2.5 text-[15px] hover:bg-ultra-soft">
          <span className={`h-2.5 w-2.5 rounded-full ${processing[0].status === "needs_speaker" ? "bg-marigold" : "animate-pulse bg-ultra"}`} aria-hidden />
          {processing[0].status === "needs_speaker"
            ? "An uploaded recording needs you: pick which voice is yours."
            : `Analysing ${processing.length === 1 ? "a new recording" : `${processing.length} new recordings`}. Your progress updates when it's done.`}
        </Link>
      )}

      <section className="flex flex-col gap-6 rounded-[2.5rem] bg-paper/70 p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">
              You&apos;re speaking at {profile.level ?? "–"} level
            </h1>
            <p className="mt-3 text-ink-soft">
              Based on your last {Math.min(profile.sessionCount, 3)} recording{profile.sessionCount === 1 ? "" : "s"}
              {profile.overallChange !== null && profile.overallChange !== 0 && (
                <>
                  , {profile.overallChange > 0 ? "up" : "down"} {Math.abs(profile.overallChange)} points from before
                </>
              )}
              .
            </p>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-3">
            <Stat label={profile.streakDays === 1 ? "day streak" : "days streak"} value={profile.streakDays} highlight={profile.streakDays > 0} />
            <Stat label="minutes analysed" value={profile.totalSpeakingMinutes} />
            <Stat label={profile.meetingCount === 1 ? "meeting" : "meetings"} value={profile.meetingCount} />
          </dl>
        </div>
        <Voiceprint skills={vpSkills} overall={profile.overall} size={380} />
      </section>

      {next && (
        <section className="flex flex-col gap-4 rounded-[2rem] bg-ultra p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="max-w-xl">
            <p className="text-[15px] font-medium text-ultra-soft">Next up</p>
            <h2 className="mt-1 font-display text-3xl font-bold leading-tight">{next.lesson.title}</h2>
            <p className="mt-2 text-ultra-soft">{next.lesson.why}</p>
          </div>
          <Link
            href={`/lessons/${next.sessionId}/${next.index}`}
            className="shrink-0 self-start rounded-full bg-marigold px-6 py-3 font-semibold text-ink shadow-[0_3px_0_#c98f00] transition-transform hover:-translate-y-0.5 sm:self-center"
          >
            Start lesson
          </Link>
        </section>
      )}

      <div className="grid gap-10 lg:grid-cols-2">
        <section>
          <SectionTitle>Your goals</SectionTitle>
          <div className="flex flex-col gap-3">
            {profile.goals.map((g) => (
              <GoalMeter key={g.id} goal={g} />
            ))}
          </div>
        </section>

        <section>
          <SectionTitle>From your recordings</SectionTitle>
          {profile.moments.length ? (
            <div className="flex flex-col gap-8">
              {profile.moments.slice(0, 2).map((m, i) => (
                <MomentCard
                  key={i}
                  {...m}
                  footer={
                    <Link href={`/sessions/${m.sessionId}`} className="text-sm font-semibold text-ultra hover:underline">
                      {m.topic ?? "Open recording"}, {formatDate(m.date, false)}
                    </Link>
                  }
                />
              ))}
            </div>
          ) : (
            <p className="rounded-2xl bg-paper p-4 text-ink-soft">
              You answered every question well in your recent recordings. Connect the desktop app to get feedback from real meetings.
            </p>
          )}
        </section>
      </div>

      {profile.recurringWeakSounds.length > 0 && (
        <section>
          <SectionTitle>Sounds to practise</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {profile.recurringWeakSounds.map((s) => (
              <Link
                key={s.phoneme}
                href={`/practice/sound/${encodeURIComponent(s.phoneme)}`}
                className="group flex items-center gap-3 rounded-full bg-paper py-2 pl-4 pr-2 hover:bg-ultra-soft"
              >
                <span className="font-display text-xl font-bold">/{s.phoneme}/</span>
                {s.exampleWords.length > 0 && <span className="text-[15px] text-ink-soft">{s.exampleWords.slice(0, 3).join(", ")}</span>}
                <span className={`rounded-full bg-sky px-2.5 py-0.5 font-display font-bold tabular-nums ${scoreClass(s.averageAccuracy)}`}>
                  {s.averageAccuracy}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionTitle action={<ButtonLink href="/sessions" variant="ghost">All recordings</ButtonLink>}>Recent recordings</SectionTitle>
        <RecentList sessions={sessions.slice(0, 5)} />
      </section>
    </div>
  );
}

function Stat({ label, value, highlight = false }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className="flex flex-col">
      <dd className={`font-display text-3xl font-extrabold tabular-nums ${highlight ? "text-ultra" : ""}`}>{value}</dd>
      <dt className="text-sm text-ink-soft">{label}</dt>
    </div>
  );
}

function Welcome({ processingId }: { processingId?: string }) {
  return (
    <section className="grid items-center gap-10 rounded-[2.5rem] bg-paper/70 p-8 sm:p-12 lg:grid-cols-[1fr_auto]">
      <div className="max-w-lg">
        <h1 className="font-display text-5xl font-extrabold leading-[1.02] tracking-tight">Let&apos;s hear how you speak</h1>
        <p className="mt-4 text-lg text-ink-soft">
          Talk for two minutes about anything. You&apos;ll see your level, what you do well, and lessons built from your own sentences.
          Connect the desktop app and every meeting keeps your progress up to date.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink href="/practice">Record your first practice</ButtonLink>
          <ButtonLink href="/connect" variant="light">
            Set up the desktop app
          </ButtonLink>
        </div>
        {processingId && (
          <p className="mt-6">
            <Link href={`/sessions/${processingId}`} className="font-semibold text-ultra hover:underline">
              Your first recording is being analysed. See it here.
            </Link>
          </p>
        )}
      </div>
      <Voiceprint skills={toVoiceprintSkills([])} overall={null} interactive={false} size={300} />
    </section>
  );
}
