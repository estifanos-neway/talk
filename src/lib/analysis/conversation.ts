import type { ConversationTurn, TranscriptSegment } from "../types";

/**
 * Builds the conversation from the two tracks, and spots "leakage": other people's voices picked up by the
 * user's mic (no headphones). A mic segment counts as leakage when it overlaps in time with a call-audio
 * segment and says mostly the same words.
 */

const tokens = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9']+/g) ?? []);

/** Share of the smaller set's words that also appear in the other set (0-1). */
function overlap(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / Math.min(ta.size, tb.size);
}

const TIME_SLACK_MS = 1500;
const LEAK_THRESHOLD = 0.6;

export function findLeakage(mic: TranscriptSegment[], others: TranscriptSegment[]): Set<TranscriptSegment> {
  const leaked = new Set<TranscriptSegment>();
  for (const m of mic) {
    for (const o of others) {
      const overlapsInTime = m.startMs < o.endMs + TIME_SLACK_MS && o.startMs < m.endMs + TIME_SLACK_MS;
      if (overlapsInTime && overlap(m.text, o.text) >= LEAK_THRESHOLD) {
        leaked.add(m);
        break;
      }
    }
  }
  return leaked;
}

export function buildConversation(mic: TranscriptSegment[], others: TranscriptSegment[]): ConversationTurn[] {
  const turns: ConversationTurn[] = [
    ...mic.map((s) => ({ ...s, speaker: "me" as const })),
    ...others.map((s) => ({ ...s, speaker: "others" as const })),
  ].sort((a, b) => a.startMs - b.startMs);

  // Merge consecutive segments from the same side into one turn.
  const merged: ConversationTurn[] = [];
  for (const t of turns) {
    const last = merged[merged.length - 1];
    if (last && last.speaker === t.speaker && t.startMs - last.endMs < 4000) {
      last.text = `${last.text} ${t.text}`;
      last.endMs = Math.max(last.endMs, t.endMs);
    } else {
      merged.push({ ...t });
    }
  }
  return merged;
}

export function formatConversation(turns: ConversationTurn[]): string {
  const ts = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;
  return turns.map((t) => `[${ts(t.startMs)}] ${t.speaker === "me" ? "SPEAKER (the person being coached)" : "OTHERS"}: ${t.text}`).join("\n");
}
