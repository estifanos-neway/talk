import { Suspense } from "react";
import { Artwork } from "@/components/gallery";
import { currentUserId } from "@/lib/current-user";
import { DEFAULT_GOAL, GOAL_CHOICES } from "@/lib/goal/daily";
import { chosenGoal } from "@/lib/goal/service";
import { safeNext } from "@/lib/accounts/safe-next";
import { chooseGoal } from "./actions";

/**
 * Pick a daily goal: four big choices with 10 minutes already ticked, and one button. Shown once after creating an
 * account (Today sends new accounts here), and any time from the menu.
 */
export default function GoalPage(props: PageProps<"/goal">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Picker {...props} />
    </Suspense>
  );
}

async function Picker({ searchParams }: PageProps<"/goal">) {
  const userId = await currentUserId();
  const [current, sp] = await Promise.all([chosenGoal(userId), searchParams]);
  const next = safeNext(typeof sp.next === "string" ? sp.next : "/");
  const picked = current ?? DEFAULT_GOAL;

  return (
    <form action={chooseGoal} className="screen-fixed flex flex-col lg:grid lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)] lg:gap-[72px]">
      <input type="hidden" name="next" value={next} />
      <div className="flex min-h-0 flex-1 flex-col">
        <h1 className="serif mt-6 text-[clamp(38px,10.5vw,48px)] italic lg:mt-10 lg:text-[64px]">How much a day?</h1>
        <fieldset className="mt-6 flex flex-col gap-2.5">
          <legend className="sr-only">Daily goal</legend>
          {GOAL_CHOICES.map((c) => (
            <label
              key={c.minutes}
              className="flex min-h-[64px] cursor-pointer items-center gap-4 rounded-[14px] border border-line bg-white px-5 has-[:checked]:border-ink has-[:checked]:shadow-[inset_0_0_0_1px_var(--ink)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-olive"
            >
              <input type="radio" name="minutes" value={c.minutes} defaultChecked={c.minutes === picked} className="peer sr-only" />
              <span className="w-[76px] text-[21px] font-medium">{c.minutes} min</span>
              <span className="flex-1 text-[16px] text-muted">{c.name}</span>
              <svg width="24" height="24" viewBox="0 0 24 24" className="invisible fill-none stroke-olive stroke-[2.4] peer-checked:visible" aria-hidden>
                <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </label>
          ))}
        </fieldset>
        <p className="mt-4 text-[14px] text-muted">Lessons and talks you record count. Two days a week can be rest days.</p>
        <div className="mt-auto pt-8">
          <button type="submit" className="flex min-h-[52px] w-full items-center justify-center rounded-[10px] bg-ink text-[17px] font-medium text-white hover:bg-[#41413e]">
            Continue
          </button>
        </div>
      </div>
      <Artwork className="hidden lg:block" sizes="(min-width: 1024px) 600px, 0px" position="50% 40%" />
    </form>
  );
}
