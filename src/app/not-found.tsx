import { PrimaryLink, SecondaryLink } from "@/components/gallery";

export const metadata = { title: "Not here: Talk" };

/**
 * Any address Talk doesn't have, and anything that's gone (a deleted recording, a stop no longer on the path): one calm
 * screen with the way back, inside the usual menu.
 */
export default function NotFound() {
  return (
    <div className="screen flex flex-col justify-center gap-5 lg:max-w-[560px]">
      <h1 className="serif text-[clamp(42px,11.5vw,56px)] italic lg:text-[84px]">
        Nothing here<span className="text-olive">.</span>
      </h1>
      <p className="max-w-[34ch] text-[18px] text-muted">
        This page doesn&rsquo;t exist, or what was on it has been deleted. Everything else is where you left it.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <PrimaryLink href="/">Back to Today</PrimaryLink>
        <SecondaryLink href="/path">Your path</SecondaryLink>
      </div>
    </div>
  );
}
