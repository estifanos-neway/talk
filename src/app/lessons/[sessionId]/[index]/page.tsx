import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Drill } from "@/components/drill";
import { LessonDoneButton } from "@/components/lesson-done";
import { SectionTitle } from "@/components/ui";
import { getLessonStatuses, getSession } from "@/lib/db";
import { SKILLS } from "@/lib/types";

export default function LessonPage({ params }: PageProps<"/lessons/[sessionId]/[index]">) {
  return (
    <Suspense fallback={<p className="py-20 text-center text-ink-soft">Loading…</p>}>
      <Lesson params={params} />
    </Suspense>
  );
}

async function Lesson({ params }: { params: PageProps<"/lessons/[sessionId]/[index]">["params"] }) {
  const { sessionId, index: indexRaw } = await params;
  const index = Number(indexRaw);
  const [session, statuses] = await Promise.all([getSession(sessionId), getLessonStatuses()]);
  const lesson = session?.report?.coach.lessons[index];
  if (!session || !lesson) notFound();
  const done = statuses.get(`${sessionId}:${index}`) === "done";
  const skill = SKILLS.find((s) => s.key === lesson.skill);
  const drills = lesson.drillSentences?.length ? lesson.drillSentences : lesson.examples;

  return (
    <article className="flex flex-col gap-10">
      <header className="max-w-2xl">
        <Link href="/lessons" className="block w-fit text-[15px] font-semibold text-ultra hover:underline">
          All lessons
        </Link>
        <p className="mt-4 w-fit rounded-full bg-paper px-3 py-1 text-sm font-semibold">{skill?.label}</p>
        <h1 className="mt-3 font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">{lesson.title}</h1>
        <p className="mt-4 text-lg text-ink-soft">{lesson.why}</p>
      </header>

      <section className="max-w-2xl">
        <SectionTitle>How it works</SectionTitle>
        <p className="text-lg leading-relaxed">{lesson.explanation}</p>
        <ul className="mt-5 flex flex-col gap-2">
          {lesson.examples.map((ex, i) => (
            <li key={i} className="rounded-2xl border-l-4 border-ultra bg-paper px-4 py-3">
              {ex}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <SectionTitle>Say it out loud</SectionTitle>
        <p className="-mt-1 mb-4 max-w-2xl text-ink-soft">Read each sentence aloud. Every word is scored, so you can see exactly what to fix.</p>
        <div className="flex flex-col gap-3">
          {drills.map((sentence, i) => (
            <Drill key={i} text={sentence} sessionId={sessionId} lessonIndex={index} />
          ))}
        </div>
      </section>

      <section className="max-w-2xl rounded-3xl bg-marigold-soft p-6">
        <SectionTitle>Try it yourself</SectionTitle>
        <p>{lesson.exercise.instructions}</p>
        <ul className="mt-3 flex flex-col gap-2">
          {lesson.exercise.items.map((item, i) => (
            <li key={i} className="rounded-2xl bg-paper/80 px-4 py-2.5">
              {item}
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <LessonDoneButton sessionId={sessionId} index={index} done={done} />
        <Link href={`/sessions/${sessionId}`} className="font-semibold text-ultra hover:underline">
          Open the recording this came from
        </Link>
      </div>
    </article>
  );
}
