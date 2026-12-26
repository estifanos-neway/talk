import type { Metadata, Viewport } from "next";
import { Anton, Figtree, Newsreader, Roboto } from "next/font/google";
import { Suspense } from "react";
import { Nav, NavView } from "@/components/nav";
import { RecordingConsent } from "@/components/recording-consent";
import { SITE_URL } from "@/lib/legal/site";
import "./globals.css";

const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"] });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });
// The giant words on the pages before Today (welcome, sign in, sign up and the other account screens).
const anton = Anton({ variable: "--font-anton", subsets: ["latin"], weight: "400" });
// Google's own sign-in button uses Roboto Medium (Google's branding rules).
const roboto = Roboto({ variable: "--font-roboto", subsets: ["latin"], weight: "500" });

const DESCRIPTION = "Talk for a minute. Hear what to fix, in your own voice, then say it better. Free to try, no account needed.";

export const metadata: Metadata = {
  title: "Talk",
  description: DESCRIPTION,
  metadataBase: new URL(SITE_URL),
  // What a shared link shows. The picture is opengraph-image.jpg beside this file (made by scripts/og-image.mjs).
  openGraph: { type: "website", siteName: "Talk", title: "Talk better in meetings, interviews and calls", description: DESCRIPTION },
  twitter: { card: "summary_large_image" },
  // Hidden from search unless a page opts in with searchable() (src/lib/public-pages.ts).
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#FBFAF6",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${newsreader.variable} ${figtree.variable} ${anton.variable} ${roboto.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans text-[17px] leading-normal">
        <Suspense fallback={<NavView pathname={null} />}>
          <Nav />
        </Suspense>
        {/* Phones and tablets: one centred column. Desktop (lg): each page lays out its own wider composition. */}
        <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col px-6 sm:px-8 lg:max-w-[1240px] lg:px-12 lg:pb-8">{children}</main>
        {/* "Before you record": opens itself before the first recording or upload. */}
        <RecordingConsent />
      </body>
    </html>
  );
}
