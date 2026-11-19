import { Practice } from "@/components/practice";

export default function Home() {
  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Practise speaking</h1>
        <p className="mt-2 max-w-2xl text-muted">
          Talk for a minute or two. You&apos;ll get scores for pronunciation, fluency, grammar, vocabulary and clarity, plus lessons
          built from what you actually said.
        </p>
      </div>
      <Practice />
    </div>
  );
}
