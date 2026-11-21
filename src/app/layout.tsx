import type { Metadata, Viewport } from "next";
import { Figtree, Newsreader } from "next/font/google";
import { Suspense } from "react";
import { Nav, NavView } from "@/components/nav";
import "./globals.css";

const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"] });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Talk",
  description: "A little clearer, in your own voice.",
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
    <html lang="en" className={`${newsreader.variable} ${figtree.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans text-[17px] leading-normal">
        <Suspense fallback={<NavView pathname={null} />}>
          <Nav />
        </Suspense>
        <main className="mx-auto w-full max-w-[1160px] flex-1 px-6 pt-4 pb-16 sm:px-8 sm:pt-6">{children}</main>
        <footer className="mx-auto w-full max-w-[1160px] px-6 sm:px-8">
          <p className="border-t border-line py-6 text-[12px] text-muted">A little clearer, in your own voice.</p>
        </footer>
      </body>
    </html>
  );
}
