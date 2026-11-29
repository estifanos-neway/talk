import { Suspense } from "react";
import { Drill } from "@/components/drill";
import { SectionTitle } from "@/components/ui";
import { listSessions } from "@/lib/db";
import { describePhoneme } from "@/lib/phonemes";
import { currentUserId } from "@/lib/current-user";

export default function SoundPage({ params }: PageProps<"/practice/sound/[phoneme]">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Sound params={params} />
    </Suspense>
  );
}

async function Sound({ params }: { params: PageProps<"/practice/sound/[phoneme]">["params"] }) {
  const phoneme = decodeURIComponent((await params).phoneme);
  const guide = describePhoneme(phoneme);
  const userId = await currentUserId();
  const sessions = await listSessions(userId, 30);

  // Words where this sound was weak, and practice sentences from pronunciation lessons that use them.
  const words = new Set<string>();
  const sentences = new Set<string>();
  for (const s of sessions) {
    if (!s.report) continue;
    const weak = s.report.pronunciation.weakPhonemes.find((p) => p.phoneme === phoneme);
    weak?.exampleWords.forEach((w) => words.size < 8 && words.add(w));
    for (const l of s.report.coach.lessons) {
      if (l.skill !== "pronunciation") continue;
      for (const sentence of l.drillSentences ?? []) {
        if ([...words].some((w) => sentence.toLowerCase().includes(w))) sentences.add(sentence);
      }
    }
  }
  const wordList = [...words];

  return (
    <article className="flex flex-col gap-8 pt-1 pb-8 lg:grid lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-[72px] lg:pt-2">
      <header className="flex flex-col gap-3 lg:sticky lg:top-6 lg:self-start">
        <h1 className="serif text-[clamp(64px,18vw,96px)] italic leading-none">/{phoneme}/</h1>
        <p className="text-[18px]">{guide.sound[0].toUpperCase() + guide.sound.slice(1)}.</p>
        <p className="text-[15px] text-muted">{guide.tip}</p>
        <p className="mt-1 text-[14px] font-medium">Hear each one, then say it. Talk listens for a clear /{phoneme}/.</p>
      </header>

      <div className="flex flex-col gap-8">
        {wordList.length > 0 && (
          <section>
            <SectionTitle>Words you found hard</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              {wordList.map((w) => (
                <Drill key={w} text={w} />
              ))}
            </div>
          </section>
        )}

        {sentences.size > 0 && (
          <section>
            <SectionTitle>In a sentence</SectionTitle>
            <div className="flex flex-col gap-3">
              {[...sentences].slice(0, 4).map((s) => (
                <Drill key={s} text={s} />
              ))}
            </div>
          </section>
        )}

        {wordList.length === 0 && sentences.size === 0 && <p className="text-[17px] text-muted">No recent recordings had trouble with this sound. Nice work.</p>}
      </div>
    </article>
  );
}
