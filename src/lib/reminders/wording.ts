/**
 * What the reminder says. Pure, for tests. Reminders give a small lift and wear out when they repeat, so the wording
 * changes from day to day and always names the learner's actual next stop and its minutes. Calm, never guilt: no
 * "don't break your streak", no exclamation marks, no emoji.
 */

export interface NextStop {
  /** The stop's name on the path, e.g. "Pause at the end of a thought". */
  label: string;
  minutes: number;
}

export interface Notice {
  title: string;
  body: string;
}

const min = (n: number) => `${n} minute${n === 1 ? "" : "s"}`;

const LAST_NOTE = "This is the last reminder for now. They start again when you open Talk.";

/**
 * Today's reminder. `sent` is how many came before, so consecutive days read differently. `outside`: all their
 * recordings are calls and dictation, so it names the next thing and leaves the goal's minutes out. `last`: they
 * haven't opened Talk in weeks, and this one says that no more will come.
 */
export function reminderText(stop: NextStop | null, status: { goal: number; today: number; left: number }, sent: number, { outside = false, last = false } = {}): Notice {
  const notice = outside ? outsideText(stop, sent) : dailyText(stop, status, sent);
  return last ? { ...notice, body: `${notice.body} ${LAST_NOTE}` } : notice;
}

function outsideText(stop: NextStop | null, sent: number): Notice {
  if (!stop) return { title: "One thing to work on", body: "See what Talk noticed in your recordings." };
  const variants: Notice[] = [
    { title: `Next to work on: ${lower(stop.label)}`, body: `It comes from your own recordings. About ${stop.minutes} min.` },
    { title: `${stop.label}, about ${stop.minutes} min`, body: "The next thing to work on, from your own recordings." },
  ];
  return variants[Math.abs(sent) % variants.length];
}

const lower = (s: string) => `${s.charAt(0).toLowerCase()}${s.slice(1)}`;

function dailyText(stop: NextStop | null, status: { goal: number; today: number; left: number }, sent: number): Notice {
  const left = status.left;
  const next = stop ? `${stop.label} is next. About ${stop.minutes} min.` : "Talk for a minute about anything, and your path grows.";
  const variants: Notice[] = [
    { title: `${min(left)} to today's goal`, body: next },
    stop
      ? { title: `${stop.label}, about ${stop.minutes} min`, body: status.today > 0 ? `${min(status.today)} done today, ${left} to go.` : `Your goal today is ${min(status.goal)}.` }
      : { title: "A minute of talking counts", body: "Say something about your day, and your path grows." },
    { title: "A few minutes for your speaking", body: stop ? `Pick up where you left off: ${lower(stop.label)}, about ${stop.minutes} min.` : next },
  ];
  return variants[Math.abs(sent) % variants.length];
}

/** The short note when a recorded talk met the goal while the learner wasn't looking at Talk. */
export function goalNoteText(status: { today: number; daysThisWeek: number }): Notice {
  const days = status.daysThisWeek;
  return {
    title: "Today's goal, done",
    body: `${min(status.today)} today. ${days === 1 ? "Your first day this week" : `${days} days this week`}.`,
  };
}
