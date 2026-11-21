"use client";

/**
 * Remembers the pages visited in this tab, so the back link can name and return to wherever the user came from.
 * Kept in sessionStorage (per tab); every access is guarded because storage can be unavailable.
 */
const KEY = "talk:history";
const MAX = 30;

function read(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

function write(stack: string[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(stack.slice(-MAX)));
  } catch {
    // No storage: the back link falls back to the page's parent.
  }
}

/** Called on every page change. Going back (to the page before last) pops instead of pushing. */
export function recordVisit(path: string) {
  const stack = read();
  if (stack.at(-1) === path) return;
  if (stack.at(-2) === path) stack.pop();
  else stack.push(path);
  write(stack);
}

/** The page visited before the current one, if any. */
export function previousPage(): string | null {
  return read().at(-2) ?? null;
}

/** A short, human name for a page, for "‹ Today" style back links. */
export function pageName(path: string): string {
  const p = path.split("?")[0];
  if (p === "/") return "Today";
  if (p === "/sessions") return "Recordings";
  if (p === "/sessions/new") return "Add recording";
  if (/^\/sessions\/[^/]+\/moments\//.test(p)) return "Practice";
  if (/^\/sessions\/[^/]+\/details$/.test(p)) return "A closer listen";
  if (/^\/sessions\/[^/]+$/.test(p)) return "Recording";
  if (p === "/lessons") return "Learning";
  if (p.startsWith("/lessons/")) return "Lesson";
  if (p.startsWith("/practice/sound/")) return "Sound practice";
  if (p === "/practice") return "Practice";
  if (p === "/connect") return "Connect";
  if (p === "/path") return "Your path";
  if (p === "/lab") return "What Talk sees";
  return "Back";
}
