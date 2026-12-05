"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/errors/report";

/**
 * When even the menu and page frame fail (the root layout): a page of its own, without the site's stylesheet, so its
 * few styles are written here in Talk's paper, charcoal and one olive full stop. Reported like any page error. TAL-50.
 */
export default function GlobalError({ error }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    reportClientError(error, "global");
  }, [error]);
  const btn = { display: "inline-block", minHeight: 48, boxSizing: "border-box" as const, padding: "12px 22px", borderRadius: 7, fontWeight: 500, fontSize: 17, textDecoration: "none" };
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", background: "#fbfaf6", color: "#292929", fontFamily: "system-ui, -apple-system, sans-serif", display: "flex", alignItems: "center" }}>
        <title>Talk</title>
        <main style={{ maxWidth: 560, padding: "0 24px", margin: "0 auto" }}>
          <h1 style={{ fontFamily: "Georgia, serif", fontStyle: "italic", fontWeight: 400, fontSize: 48, lineHeight: 1.1, margin: "0 0 20px" }}>
            That didn&rsquo;t load<span style={{ color: "#626744" }}>.</span>
          </h1>
          <p style={{ fontSize: 18, color: "#74716c", maxWidth: "34ch", margin: "0 0 24px" }}>Probably a dropped connection. What you did so far is saved.</p>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {/* A full reload: the app itself didn't start, so its own retry may not work. */}
            <a href="" onClick={(e) => { e.preventDefault(); window.location.reload(); }} style={{ ...btn, background: "#292929", color: "#fff" }}>
              Reload
            </a>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load: the app itself didn't start */}
            <a href="/" style={{ ...btn, border: "1px solid #b9b6ae", color: "#292929" }}>
              Back to Today
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
