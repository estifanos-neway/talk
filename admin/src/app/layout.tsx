import type { Metadata, Viewport } from "next";
import { Figtree, Newsreader } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], axes: ["opsz"] });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Talk admin",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#FBFAF6", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${newsreader.variable} ${figtree.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans text-[16px] leading-normal">
        <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col px-4 sm:px-8 lg:px-12">{children}</main>
      </body>
    </html>
  );
}
