import { Suspense } from "react";
import Link from "next/link";
import { Drill } from "@/components/drill";
import { SectionTitle } from "@/components/ui";
import { listSessions } from "@/lib/db";
import { describePhoneme } from "@/lib/phonemes";

export default function SoundPage({ params }: PageProps<"/practice/sound/[phoneme]">) {
  return (
    <Suspense fallback={<p className="py-20 text-center text-ink-soft">Loading…</p>}>
      <Sound params={params} />
    </Suspense>
  );
}

async function Sound({ params }: { params: PageProps<"/practice/sound/[phoneme]">["params"] }) {
  const phoneme = decodeURIComponent((await params).phoneme);
  const guide = describePhoneme(phoneme);
  const sessions = await listSessions(30);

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
    <article className="flex flex-col gap-10">
      <header className="max-w-2xl">
        <Link href="/" className="block w-fit text-[15px] font-semibold text-ultra hover:underline">
          Today
        </Link>
        <h1 className="mt-4 font-display text-5xl font-extrabold tracking-tight">/{phoneme}/</h1>
        <p className="mt-2 text-xl">Practise {guide.sound}.</p>
        <p className="mt-4 rounded-3xl bg-paper p-5 text-lg leading-relaxed">{guide.tip}</p>
      </header>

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

      {wordList.length === 0 && sentences.size === 0 && (
        <p className="text-ink-soft">No recent recordings had trouble with this sound. Nice work.</p>
      )}
    </article>
  );
}
