import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AccentCheck } from "@/components/accent-check";
import { getAccentItems } from "@/lib/curriculum/service";

/** One sound from the accent list: listen again, and choose again if you changed your mind. */
export default function AccentSoundPage({ params }: PageProps<"/accent/[skill]">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <One params={params} />
    </Suspense>
  );
}

async function One({ params }: { params: PageProps<"/accent/[skill]">["params"] }) {
  const id = decodeURIComponent((await params).skill);
  const item = (await getAccentItems()).find((i) => i.id === id);
  if (!item) notFound();
  return <AccentCheck items={[item]} mode="one" />;
}
