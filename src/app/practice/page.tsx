import { Suspense } from "react";
import { Practice } from "@/components/practice";

export default function PracticePage({ searchParams }: PageProps<"/practice">) {
  return (
    <div className="flex flex-col gap-6">
      <div className="max-w-2xl">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Practise speaking</h1>
        <p className="mt-2 text-ink-soft">
          Pick a topic and talk. You&apos;ll get feedback on pronunciation, grammar, word choice and whether you got your point across.
        </p>
      </div>
      <Suspense fallback={<Practice />}>
        <PracticeWithTopic searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PracticeWithTopic({ searchParams }: { searchParams: PageProps<"/practice">["searchParams"] }) {
  const topic = (await searchParams).topic;
  return <Practice initialTopic={typeof topic === "string" ? topic.slice(0, 300) : undefined} />;
}
