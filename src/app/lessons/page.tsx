import { Suspense } from "react";
import Link from "next/link";
import { Artwork, PrimaryLink } from "@/components/gallery";
import { Icons, RowLink } from "@/components/next-step";
import { getLessonStatuses, listSessions } from "@/lib/db";
import { buildProfile, type LessonRef } from "@/lib/profile";
import type { SkillName } from "@/lib/types";
import { currentUserId } from "@/lib/current-user";

export default function LearningPage({ searchParams }: PageProps<"/lessons">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Learning searchParams={searchParams} />
    </Suspense>
  );
}

const SKILL_ICON: Record<SkillName, React.ReactNode> = {
  pronunciation: Icons.sound,
  prosody: Icons.sound,
  fluency: Icons.mic,
  grammar: Icons.book,
  vocabulary: Icons.book,
  clarity: Icons.meeting,
  relevance: Icons.meeting,
};

const lessonHref = (l: LessonRef) => `/lessons/${l.sessionId}/${l.index}`;

async function Learning({ searchParams }: { searchParams: PageProps<"/lessons">["searchParams"] }) {
  const showDone = (await searchParams).show === "done";
  const userId = await currentUserId();
  const [sessions, statuses] = await Promise.all([listSessions(userId), getLessonStatuses(userId)]);
  const profile = buildProfile(sessions, [], statuses);
  const todo = profile.lessons.filter((l) => l.status === "todo");
  const done = profile.lessons.filter((l) => l.status === "done");
  const next = todo[0];
  const sounds = profile.recurringWeakSounds.slice(0, 2);

  const hero = (
    <div className="flex items-start justify-between gap-5">
      <h1 className="serif text-[clamp(44px,12vw,60px)] lg:text-[84px]">
        <span className="block italic">{next ? "Your next" : "All caught"}</span>
        <span className="block italic">{next ? "small step." : "up."}</span>
      </h1>
      <Artwork className="h-[96px] w-[76px] shrink-0 lg:hidden" sizes="76px" priority />
    </div>
  );

  const recommended = next ? (
    <div>
      <p className="serif text-[18px] text-olive italic">Recommended</p>
      <p className="mt-1 text-[20px] leading-snug font-medium lg:text-[24px]">{next.lesson.title}</p>
      <p className="mt-1 mb-5 text-[14px] text-muted">From {next.sessionTopic ?? "a recent recording"}</p>
      <PrimaryLink href={lessonHref(next)}>Start lesson</PrimaryLink>
    </div>
  ) : (
    <div>
      <p className="mb-5 text-muted">New lessons arrive with your next recording.</p>
      <PrimaryLink href="/practice">Practise speaking</PrimaryLink>
    </div>
  );

  const list = (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="mb-1 text-[14px] text-muted">{showDone ? "Completed" : "Also on your list"}</p>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {!showDone &&
          sounds.map((s) => (
            <li key={s.phoneme}>
              <RowLink href={`/practice/sound/${encodeURIComponent(s.phoneme)}`} icon={Icons.sound} title={`Sound practice: /${s.phoneme}/`} detail={s.exampleWords.slice(0, 3).join(", ") || "Read-aloud drills"} />
            </li>
          ))}
        {(showDone ? done : todo.slice(1)).map((l) => (
          <li key={`${l.sessionId}:${l.index}`}>
            <RowLink href={lessonHref(l)} icon={showDone ? Icons.check : SKILL_ICON[l.lesson.skill]} title={l.lesson.title} detail={l.sessionTopic ?? "Recent recording"} />
          </li>
        ))}
      </ul>
      {done.length > 0 && (
        <Link href={showDone ? "/lessons" : "/lessons?show=done"} className="mt-3 flex items-center justify-between py-2 text-[15px]">
          <span className="serif text-[18px] italic">{showDone ? "Back to your list" : `Completed (${done.length})`}</span>
          <svg width="8" height="13" viewBox="0 0 8 13" className="fill-none stroke-muted stroke-[1.5]" aria-hidden>
            <path d="m1.5 1.5 5 5-5 5" />
          </svg>
        </Link>
      )}
    </div>
  );

  return (
    <div className="screen-fixed flex flex-col gap-6 pt-2 lg:grid lg:grid-cols-[minmax(0,1fr)_300px_minmax(0,1fr)] lg:gap-14 lg:pt-4">
      <div className="flex flex-col gap-7 lg:justify-between">
        {hero}
        {recommended}
      </div>
      <Artwork className="hidden lg:block lg:h-full" sizes="300px" priority />
      <div className="flex min-h-0 flex-1 flex-col lg:pt-6">{list}</div>
    </div>
  );
}
