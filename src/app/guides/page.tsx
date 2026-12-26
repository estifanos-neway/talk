import { GuideList, StartTalking } from "@/components/guide-parts";
import { searchable } from "@/lib/public-pages";

export const metadata = searchable({
  path: "/guides",
  title: "Speaking guides for meetings, interviews and calls: Talk",
  description: "Short guides to speaking more clearly: meetings, filler words, English pronunciation and job interviews. With examples and exercises to try out loud.",
});

export default function GuidesPage() {
  return (
    <div className="flex flex-col gap-10 pt-2 pb-16 lg:grid lg:grid-cols-[minmax(0,680px)_320px] lg:justify-between lg:gap-x-20 lg:pt-4">
      <header className="lg:col-span-2">
        <h1 className="serif text-[clamp(44px,12vw,60px)] leading-[1.02] italic lg:text-[84px]">
          Speaking guides<span className="text-olive not-italic">.</span>
        </h1>
        <p className="mt-4 max-w-[46ch]">Short reads with something to try out loud in each.</p>
      </header>
      <GuideList />
      <aside>
        <StartTalking from="all" text="Or skip the reading: talk for a minute and hear what to fix, in your own voice." />
      </aside>
    </div>
  );
}
