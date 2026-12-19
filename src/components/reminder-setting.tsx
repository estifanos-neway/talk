"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { forgetDevice, rememberDevice, updateReminder } from "@/app/settings/reminder-actions";
import { REMINDER_NOTE } from "@/lib/legal/consent";
import type { ReminderSettings } from "@/lib/reminders/service";

/** Every half hour from 6 AM to 10 PM: when a reminder is welcome, never in the night. */
const TIMES = Array.from({ length: 33 }, (_, i) => 6 * 60 + i * 30);
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function keyBytes(base64: string) {
  const b = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
}

const noop = () => () => {};
const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Asks this browser for notifications and remembers it. Returns why it couldn't, or null when it worked. */
async function subscribeThisBrowser(vapidKey: string): Promise<string | null> {
  if (!pushSupported()) return "This browser can't show notifications from Talk.";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "Notifications are blocked for Talk in this browser.";
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) }));
  return (await rememberDevice(JSON.parse(JSON.stringify(sub)))) ? null : "Notifications couldn't be set up in this browser.";
}

/**
 * Settings row for the daily reminder: one switch turns it on (at the time the learner usually practises) or off.
 * When on, the time and the way (a notification on this device, or an email) can be changed; each change saves.
 */
export function ReminderSetting({ initial, vapidKey, guest }: { initial: ReminderSettings; vapidKey: string | null; guest: boolean }) {
  const [s, setS] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  // Known only in the browser; the server renders as if notifications weren't possible here.
  const supported = useSyncExternalStore(noop, pushSupported, () => false);
  const canPushHere = Boolean(vapidKey) && supported;

  const save = (next: { enabled: boolean; minuteOfDay: number; channel: "push" | "email" }) =>
    start(async () => {
      setError(null);
      let channel = next.channel;
      if (next.enabled && channel === "push") {
        const why = vapidKey ? await subscribeThisBrowser(vapidKey).catch(() => "Notifications couldn't be set up in this browser.") : "Notifications aren't available yet.";
        if (why) {
          if (!s.canEmail) {
            setError(`${why} ${guest ? "Make an account to get the reminder by email instead." : ""}`.trim());
            return;
          }
          // Falls back to email, and says so.
          channel = "email";
          setError(`${why} It will come by email instead.`);
        }
      }
      if (!next.enabled && s.channel === "push" && pushSupported()) {
        const reg = await navigator.serviceWorker.getRegistration("/").catch(() => undefined);
        const sub = await reg?.pushManager.getSubscription().catch(() => null);
        if (sub) await forgetDevice(sub.endpoint).catch(() => null);
      }
      const res = await updateReminder({ ...next, channel });
      if (res.ok) setS(res.settings);
      else setError(res.error);
    });

  const firstWay: "push" | "email" = canPushHere ? "push" : s.canEmail ? "email" : "push";
  const unavailable = !canPushHere && !s.canEmail;
  const detail = s.enabled
    ? `${clock(s.minuteOfDay)} · ${s.channel === "push" ? "as a notification" : "by email"}`
    : unavailable
      ? guest
        ? "Make an account to get it by email"
        : "Not available in this browser"
      : "One nudge a day, at a time you choose";

  return (
    <div className="border-b border-line py-4">
      <div className="flex items-center gap-4">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${s.enabled ? "bg-olive" : "bg-tint"}`} aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" className={`fill-none stroke-[1.6] ${s.enabled ? "stroke-white" : "stroke-ink"}`}>
            <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />
          </svg>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-medium">Daily reminder</span>
          <span className="block text-[14px] text-muted">{detail}</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={s.enabled}
          aria-label="Daily reminder"
          disabled={busy || (!s.enabled && unavailable)}
          onClick={() => save({ enabled: !s.enabled, minuteOfDay: s.minuteOfDay, channel: s.enabled ? s.channel : firstWay })}
          className={`relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors disabled:opacity-50 ${s.enabled ? "bg-ink" : "bg-tint-strong"}`}
        >
          <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white shadow transition-[left] ${s.enabled ? "left-[25px]" : "left-[3px]"}`} />
        </button>
      </div>

      {s.enabled && (
        <div className="mt-4 flex flex-col gap-3 pl-[52px]">
          <label className="flex items-center justify-between gap-3 text-[15px]">
            <span className="text-muted">Time</span>
            <select
              value={s.minuteOfDay}
              disabled={busy}
              onChange={(e) => save({ enabled: true, minuteOfDay: Number(e.target.value), channel: s.channel })}
              className="rounded-[7px] bg-tint px-3 py-2 text-[15px] text-ink outline-none focus:shadow-[inset_0_0_0_1.5px_var(--ink)]"
            >
              {(TIMES.includes(s.minuteOfDay) ? TIMES : [...TIMES, s.minuteOfDay].sort((a, b) => a - b)).map((m) => (
                <option key={m} value={m}>
                  {clock(m)}
                </option>
              ))}
            </select>
          </label>
          {(canPushHere || s.channel === "push") && s.canEmail && (
            <div className="flex items-center justify-between gap-3 text-[15px]">
              <span className="text-muted">Way</span>
              <span className="flex rounded-[8px] bg-tint p-[3px]" role="radiogroup" aria-label="How the reminder comes">
                {(["push", "email"] as const).map((way) => (
                  <button
                    key={way}
                    type="button"
                    role="radio"
                    aria-checked={s.channel === way}
                    disabled={busy || (way === "push" && !canPushHere)}
                    onClick={() => s.channel !== way && save({ enabled: true, minuteOfDay: s.minuteOfDay, channel: way })}
                    className={`rounded-[6px] px-3 py-1.5 text-[14px] ${s.channel === way ? "bg-white font-medium text-ink shadow-sm" : "text-muted"}`}
                  >
                    {way === "push" ? "Notification" : "Email"}
                  </button>
                ))}
              </span>
            </div>
          )}
          <p className="text-[13px] text-muted">
            {s.channel === "email" && s.email ? `To ${s.email}. ` : ""}
            {REMINDER_NOTE} Times are in your time zone ({s.timeZone.replace(/_/g, " ")}).
          </p>
        </div>
      )}
      {error && (
        <p className="mt-3 pl-[52px] text-[14px]" role="status">
          {error}
        </p>
      )}
    </div>
  );
}

/** The "Stop these reminders" page: turns the reminder off as it opens, then says so. */
export function ReminderOff({ token }: { token: string }) {
  const [state, setState] = useState<"working" | "off" | "bad">(token ? "working" : "bad");
  useEffect(() => {
    if (!token) return;
    fetch(`/api/reminders/off?t=${encodeURIComponent(token)}`, { method: "POST" })
      .then((r) => setState(r.ok ? "off" : "bad"))
      .catch(() => setState("bad"));
  }, [token]);
  if (state === "working") return <p className="text-[17px] text-muted">Turning them off…</p>;
  if (state === "bad")
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[17px]">This link doesn&apos;t work any more.</p>
        <p className="text-[15px] text-muted">
          Sign in and turn the reminder off in{" "}
          <Link href="/settings" className="text-ink underline underline-offset-[5px]">
            Settings
          </Link>
          .
        </p>
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[17px]">Talk won&apos;t send you daily reminders or feedback emails any more.</p>
      <p className="text-[15px] text-muted">
        Changed your mind? Turn them back on in{" "}
        <Link href="/settings" className="text-ink underline underline-offset-[5px]">
          Settings
        </Link>
        .
      </p>
    </div>
  );
}
