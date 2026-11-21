import { Suspense } from "react";
import { Practice } from "@/components/practice";

export default function PracticePage({ searchParams }: PageProps<"/practice">) {
  return (
    <Suspense fallback={<Practice />}>
      <PracticeWithTopic searchParams={searchParams} />
    </Suspense>
  );
}

async function PracticeWithTopic({ searchParams }: { searchParams: PageProps<"/practice">["searchParams"] }) {
  const topic = (await searchParams).topic;
  return <Practice initialTopic={typeof topic === "string" ? topic.slice(0, 300) : undefined} />;
}
