"use client";

import { useEffect, useState } from "react";

/** Throws while rendering, but only in the browser after the first paint, like a page that breaks on the learner's side. */
export function BreaksInBrowser() {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setBroken(true), 0);
    return () => clearTimeout(t);
  }, []);
  if (broken) throw new Error("Stand-in: this page broke in the browser (e2e test)");
  return <p>Loading…</p>;
}
