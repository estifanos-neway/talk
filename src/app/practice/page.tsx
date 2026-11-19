import { Practice } from "@/components/practice";

export default function PracticePage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="max-w-2xl">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Practise speaking</h1>
        <p className="mt-2 text-ink-soft">
          Pick a topic and talk. You&apos;ll get feedback on pronunciation, grammar, word choice and whether you got your point across.
        </p>
      </div>
      <Practice />
    </div>
  );
}
