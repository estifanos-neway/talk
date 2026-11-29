/** Small text helpers shared by the planner and the exercise builder. Pure. */

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim();
const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

function diff(original: string, corrected: string) {
  const a = original.trim().split(/\s+/);
  const b = corrected.trim().split(/\s+/);
  let start = 0;
  while (start < a.length && start < b.length && norm(a[start]) === norm(b[start])) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && norm(a[a.length - 1 - end]) === norm(b[b.length - 1 - end])) end++;
  return { a, b, start, wrong: a.slice(start, a.length - end).join(" "), right: b.slice(start, b.length - end).join(" ") };
}

/** The part of a sentence that a correction changed: "yesterday I go there" -> "yesterday I went there" gives go/went. */
export function changedPart(original: string, corrected: string): { wrong: string; right: string } {
  const { a, b, start, wrong, right } = diff(original, corrected);
  // A pure deletion ("more shorter" -> "shorter") or insertion ("I go" -> "I will go"): include a neighbouring word, so
  // there's something to tap. The word after reads more naturally; the word before if it's at the end.
  if (!wrong || !right) {
    const afterA = a[start + words(wrong)];
    const afterB = b[start + words(right)];
    if (afterA && afterB && norm(afterA) === norm(afterB)) return { wrong: `${wrong} ${afterA}`.trim(), right: `${right} ${afterB}`.trim() };
    if (start > 0) return { wrong: `${a[start - 1]} ${wrong}`.trim(), right: `${b[start - 1]} ${right}`.trim() };
  }
  return { wrong: wrong || original, right: right || corrected };
}

/** How many words differ between two sentences (after the shared start and end). */
export function changedTokens(a: string, b: string): number {
  const { wrong, right } = diff(a, b);
  return Math.max(words(wrong), words(right));
}

