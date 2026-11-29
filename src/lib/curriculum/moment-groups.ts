/** Grouping moments for the path: how many, from how many recordings, and a couple as examples. Pure (shared with the browser). */

export interface MomentGroup {
  count: number;
  recordings: number;
  /** The recording's title when they all come from one. */
  from: string | null;
  chips: string[];
}

export interface MomentLite {
  sessionId: string;
  sessionTitle: string;
  skill: string;
  wrong: string;
}

export function groupOf(moments: MomentLite[]): MomentGroup | null {
  if (!moments.length) return null;
  const sessions = [...new Set(moments.map((m) => m.sessionId))];
  const short = (t: string) => (t.split(/\s+/).length > 4 ? t.split(/\s+/).slice(0, 4).join(" ") + "…" : t);
  return {
    count: moments.length,
    recordings: sessions.length,
    from: sessions.length === 1 ? moments[0].sessionTitle : null,
    chips: moments.slice(0, 2).map((m) => `“${short(m.wrong)}”`),
  };
}
