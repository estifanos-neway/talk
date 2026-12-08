import type { ReactNode } from "react";
import { BigWords, WordStrip } from "./big-words";

/**
 * Sign-in, sign-up and the other account screens, in the welcome page's look: giant words and a strip of the painting.
 * Phones: the strip hangs from the top right edge, the words and the form sit at the bottom (where thumbs are).
 * Computers: the words stand on the left and run into the strip, the form is on the right.
 * Write a line break in the title as "\n" ("Welcome\nback."); without one, the words wrap by themselves. The title's
 * full stop and the links are the screen's olive touch.
 */
export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  const lines = title.split("\n");
  // Titles with set line breaks shrink when a line is long ("YOU STARTED."), so no line breaks again or reaches the form.
  const k = lines.length > 1 ? Math.min(1, 3.64 / Math.max(...lines.map(antonEm))) : 1;
  const size = k < 1 ? { fontSize: `calc(var(--f) * ${k.toFixed(3)})` } : undefined;
  const words = "whitespace-normal lg:max-w-[calc(var(--f)*3.7)]";
  return (
    <section className="screen relative flex flex-col pb-2 [--f:min(15vw,60px)] lg:block lg:[--f:min(170px,13vw)] [&_.underline]:text-olive [&_a]:text-olive">
      <WordStrip
        words={lines}
        sizes="(min-width: 1024px) 170px, 24vw"
        className="-top-[72px] right-[calc(50%-50vw)] h-[62vw] max-h-[300px] w-[24vw] max-w-[150px] lg:-top-[88px] lg:right-auto lg:left-[calc(var(--f)*2.82)] lg:h-dvh lg:max-h-none lg:w-[calc(var(--f)*0.94)] lg:max-w-none"
        wordsClassName={`hidden lg:block lg:top-[calc(88px+14dvh)] lg:left-[calc(var(--f)*-2.82)] ${words}`}
        wordsStyle={size}
      />
      <div className="flex-1" />
      {/* On phones the words start low enough that the form below them clears the strip. */}
      <div className="flex min-h-[calc(min(62vw,300px)-72px)] flex-col justify-end pb-5 lg:min-h-0 lg:pt-[14dvh] lg:pb-0">
        <BigWords lines={lines} style={size} className={`max-w-[calc(100%-min(24vw,150px)-12px)] lg:max-w-none ${words}`} />
      </div>
      <div className="flex flex-col gap-5 lg:absolute lg:top-[14dvh] lg:left-[calc(var(--f)*3.76+80px)] lg:w-[400px] lg:pb-8">{children}</div>
    </section>
  );
}

/** A line's width in Anton, in ems (capitals, measured in Chromium). */
const ANTON: Record<string, number> = { I: 0.23, M: 0.75, W: 0.71, E: 0.41, F: 0.4, L: 0.4, T: 0.4, Z: 0.41, Y: 0.45, S: 0.46, " ": 0.23, ".": 0.23, ",": 0.24, "'": 0.21, "’": 0.23, "!": 0.23, "-": 0.31 };
const antonEm = (line: string) => [...line.toUpperCase()].reduce((sum, ch) => sum + (ANTON[ch] ?? 0.48), 0);

type FieldProps = { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>;

export function Field({ label, hint, ...input }: FieldProps) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[14px] text-muted">{label}</span>
      <input required {...input} className="rounded-[7px] bg-tint px-4 py-3 text-[17px] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--ink)]" />
      {hint && <span className="text-[13px] text-muted">{hint}</span>}
    </label>
  );
}

export function Submit({ children, disabled }: { children: ReactNode; disabled?: boolean }) {
  return (
    <button disabled={disabled} className="mt-1 inline-flex min-h-12 items-center justify-center rounded-[7px] bg-ink px-[22px] font-medium text-white hover:bg-[#41413e] disabled:opacity-45">
      {children}
    </button>
  );
}

/** What went wrong, or what to do next, under a form. */
export function FormMessage({ children, tone = "bad" }: { children: ReactNode; tone?: "bad" | "note" }) {
  if (!children) return null;
  return (
    <p className={`text-[15px] ${tone === "bad" ? "text-bad" : "text-ink"}`} role={tone === "bad" ? "alert" : "status"}>
      {children}
    </p>
  );
}

/** "New here? Make an account" and the like, under a form. */
export function AltLine({ children }: { children: ReactNode }) {
  return <p className="text-[15px] text-muted">{children}</p>;
}
