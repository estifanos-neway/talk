import { Suspense } from "react";
import { redirect } from "next/navigation";
import { StartFlow, type StartData } from "@/components/start-flow";
import { currentAccount, currentUserId } from "@/lib/current-user";
import { getStartState, needsStart, startLevel, warmUpStatus } from "@/lib/onboarding/service";

export const metadata = { title: "Getting to know you: Talk" };

/** "Getting to know you": the first minutes in Talk, for guests and new accounts alike (src/lib/onboarding). */
export default function StartPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Start />
    </Suspense>
  );
}

async function Start() {
  const userId = await currentUserId();
  if (!(await needsStart(userId))) redirect("/");
  const [account, state] = await Promise.all([currentAccount(), getStartState(userId)]);
  const status = await warmUpStatus(userId, state);
  const level = status.kind === "fix" || status.kind === "level" || state.fixed ? await startLevel(userId) : null;
  const initial = { state, status, level } as StartData;
  return <StartFlow initial={initial} guest={Boolean(account?.isGuest)} />;
}
