import { Suspense } from "react";
import Link from "next/link";
import { ButtonLink, SectionTitle, SourceTag } from "@/components/ui";
import { getLessonStatuses, listSessions } from "@/lib/db";
import { buildProfile, type LessonRef } from "@/lib/profile";
import { SKILLS } from "@/lib/types";

export default function LessonsPage() {
  return (
    <div className="flex flex-col gap-8">
      <div className="max-w-2xl">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Lessons</h1>
        <p className="mt-2 text-ink-soft">Built from your own recordings, most important first. Each one ends with sentences to practise out loud.</p>
      </div>
      <Suspense fallback={<p className="text-ink-soft">Loading…</p>}>
        <LessonList />
      </Suspense>
    </div>
  );
}

async function LessonList() {
  const [sessions, statuses] = await Promise.all([listSessions(), getLessonStatuses()]);
  const { lessons } = buildProfile(sessions, [], statuses);
  if (!lessons.length) {
    return (
      <div className="rounded-3xl bg-paper p-8">
        <p className="font-display text-xl font-bold">Your lessons appear here after your first recording</p>
        <div className="mt-4">
          <ButtonLink href="/practice">Record a practice session</ButtonLink>
        </div>
      </div>
    );
  }
  const todo = lessons.filter((l) => l.status === "todo");
  const done = lessons.filter((l) => l.status === "done");
  return (
    <>
      <section>
        <SectionTitle>To do</SectionTitle>
        {todo.length ? <Rows lessons={todo} /> : <p className="text-ink-soft">All caught up. New lessons arrive with your next recording.</p>}
      </section>
      {done.length > 0 && (
        <section>
          <SectionTitle>Done</SectionTitle>
          <Rows lessons={done} />
        </section>
      )}
    </>
  );
}

const skillLabel = (key: string) => SKILLS.find((s) => s.key === key)?.label ?? key;

function Rows({ lessons }: { lessons: LessonRef[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {lessons.map((l) => (
        <li key={`${l.sessionId}:${l.index}`}>
          <Link href={`/lessons/${l.sessionId}/${l.index}`} className="flex items-start gap-4 rounded-3xl bg-paper p-5 hover:bg-ultra-soft">
            <span
              className={`mt-1 h-3 w-3 shrink-0 rounded-full ${l.status === "done" ? "bg-mint" : l.lesson.priority === "high" ? "bg-rose" : l.lesson.priority === "medium" ? "bg-amber" : "bg-line"}`}
              aria-label={l.status === "done" ? "Done" : `${l.lesson.priority} priority`}
            />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-lg font-bold leading-snug">{l.lesson.title}</span>
              <span className="mt-0.5 block text-[15px] text-ink-soft">{l.lesson.why}</span>
              <span className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
                <span className="rounded-full bg-sky px-2.5 py-0.5 font-semibold text-ink">{skillLabel(l.lesson.skill)}</span>
                <SourceTag source={l.source} />
                <span className="truncate">{l.sessionTopic ?? "Untitled recording"}</span>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
