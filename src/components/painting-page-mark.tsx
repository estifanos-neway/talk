"use client";

import { useLayoutEffect } from "react";

/**
 * Marks <html> while a full-painting page is on screen, so the page underneath turns sky-coloured (globals.css).
 * An effect rather than a CSS :has() check, because Next keeps pages you have left in the DOM (hidden) and :has()
 * would still see them: that turned the onboarding pages flat blue.
 */
export function PaintingPageMark() {
  useLayoutEffect(() => {
    const html = document.documentElement;
    html.classList.add("painting-page");
    return () => html.classList.remove("painting-page");
  }, []);
  return null;
}
