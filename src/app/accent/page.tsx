import { Suspense } from "react";
import { AccentCheck } from "@/components/accent-check";
import { getAccentItems } from "@/lib/curriculum/service";
import { currentUserId } from "@/lib/current-user";

/** Go through the sounds Talk heard differently, one word per screen: the undecided ones (or all, once decided). */
export default function AccentPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Check />
    </Suspense>
  );
}

async function Check() {
  const userId = await currentUserId();
  const items = await getAccentItems(userId);
  const open = items.filter((i) => i.choice === null);
  return <AccentCheck items={open.length ? open : items} mode="all" />;
}
