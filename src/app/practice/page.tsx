import { Suspense } from "react";
import { Practice } from "@/components/practice";
import { freshPromptIndex } from "@/lib/practice-prompts";

export default function PracticePage({ searchParams }: PageProps<"/practice">) {
  return (
    <Suspense fallback={<Practice />}>
      <PracticeWithTopic searchParams={searchParams} />
    </Suspense>
  );
}

async function PracticeWithTopic({ searchParams }: { searchParams: PageProps<"/practice">["searchParams"] }) {
  const { topic, after } = await searchParams;
  // "Talk about something else" (after a clean recording) starts on a different prompt from the one just spoken about.
  const startAt = typeof after === "string" ? freshPromptIndex(after) : 0;
  return <Practice initialTopic={typeof topic === "string" ? topic.slice(0, 300) : undefined} startAt={startAt} />;
}
