import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideBlock, GuideList, StartTalking } from "@/components/guide-parts";
import { GUIDES, guideBySlug } from "@/lib/guides";
import { searchable } from "@/lib/public-pages";

export const generateStaticParams = () => GUIDES.map((g) => ({ slug: g.slug }));

export async function generateMetadata({ params }: PageProps<"/guides/[slug]">): Promise<Metadata> {
  const guide = guideBySlug((await params).slug);
  return guide ? searchable({ path: `/guides/${guide.slug}`, title: guide.title, description: guide.description }) : {};
}

/** One speaking guide (src/lib/guides.ts). Phones: the way in to Talk after the intro; computers: beside the text. */
export default async function GuidePage({ params }: PageProps<"/guides/[slug]">) {
  const guide = guideBySlug((await params).slug);
  if (!guide) notFound();
  return (
    <article className="flex flex-col gap-10 pt-2 pb-16 lg:grid lg:grid-cols-[minmax(0,680px)_320px] lg:justify-between lg:gap-x-20 lg:gap-y-12 lg:pt-4">
      <header className="lg:col-span-2">
        <h1 className="serif max-w-[16ch] text-[clamp(40px,11vw,56px)] leading-[1.05] italic lg:text-[76px]">
          {guide.heading}
          <span className="text-olive not-italic">.</span>
        </h1>
        <p className="mt-5 max-w-[52ch] text-[19px] leading-[1.5]">{guide.intro}</p>
      </header>
      <aside className="lg:sticky lg:top-8 lg:col-start-2 lg:row-start-2 lg:self-start">
        <StartTalking from={guide.slug} text={guide.talk} />
      </aside>
      <div className="flex flex-col gap-10 leading-[1.6] lg:col-start-1 lg:row-start-2">
        {guide.sections.map((s) => (
          <section key={s.title}>
            <h2 className="serif text-[28px] leading-[1.2]">{s.title}</h2>
            <div className="mt-4 flex flex-col gap-4">
              {s.blocks.map((b, i) => (
                <GuideBlock key={i} block={b} />
              ))}
            </div>
          </section>
        ))}
        <nav aria-label="More guides">
          <h2 className="mb-3 text-[15px] font-semibold">More guides</h2>
          <GuideList except={guide.slug} />
        </nav>
      </div>
    </article>
  );
}
