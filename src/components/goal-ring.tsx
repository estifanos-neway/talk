/** Circumference of the ring's circle (r = 16). */
const C = 100.5;

/**
 * The daily goal as a ring: olive for the minutes done, a tick once it closes. `animate` draws it closing (the end of
 * the lesson that met the goal).
 */
export function GoalRing({ minutes, goal, size = 30, animate = false }: { minutes: number; goal: number; size?: number; animate?: boolean }) {
  const share = Math.max(0, Math.min(1, minutes / goal));
  const met = share >= 1;
  const thick = size > 60 ? 3.2 : 4;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="flex-none" role="img" aria-label={met ? "Daily goal reached" : `${minutes} of ${goal} minutes today`}>
      <circle cx="20" cy="20" r="16" fill="none" stroke="var(--olive-soft)" strokeWidth={thick} />
      {share > 0 && (
        <circle
          cx="20"
          cy="20"
          r="16"
          fill="none"
          stroke="var(--olive)"
          strokeWidth={thick}
          strokeLinecap="round"
          strokeDasharray={`${C} ${C}`}
          strokeDashoffset={C * (1 - share)}
          transform="rotate(-90 20 20)"
          className={animate ? "ring-close" : undefined}
          style={animate ? ({ "--ring-from": `${C * 0.35}` } as React.CSSProperties) : undefined}
        />
      )}
      {met && <path d="m13.5 20.5 4.5 4.5 8.5-9" fill="none" stroke="var(--olive)" strokeWidth={size > 60 ? 3 : 3.4} strokeLinecap="round" strokeLinejoin="round" className={animate ? "ring-tick" : undefined} />}
    </svg>
  );
}
