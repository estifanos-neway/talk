import "server-only";
import { CONTACT_EMAIL } from "../legal/site";
import { standInsOn, standInUrl } from "../standins/guard";

/**
 * Talk's emails (the email check and password reset). Sent through Resend when RESEND_API_KEY is set; without it
 * (development, tests) the email is written to the server log instead, so sign-up still works end to end.
 * Resend is listed in src/lib/legal/processors.ts.
 */
export interface Email {
  to: string;
  subject: string;
  /** Plain text. A simple HTML version is made from it. */
  text: string;
  /** The one link the email is about, shown as a button in the HTML version. */
  link?: { label: string; url: string };
  /** A quiet last line with its own link (the reminder's "Stop these reminders"). */
  footer?: { text: string; link: { label: string; url: string } };
  /** Extra headers, such as List-Unsubscribe for reminder emails. */
  headers?: Record<string, string>;
}

const FROM = () => process.env.EMAIL_FROM || `Talk <${CONTACT_EMAIL}>`;

/** Emails written to the log (tests read the last one to follow its link). */
export const sentToLog: Email[] = [];

export async function sendEmail(email: Email): Promise<void> {
  // End-to-end tests: the stand-in server plays Resend and keeps every email for the test to open (e2e/README.md).
  const standIn = standInsOn();
  const key = standIn ? "stand-in" : process.env.RESEND_API_KEY;
  if (!key) {
    sentToLog.push(email);
    if (sentToLog.length > 20) sentToLog.shift();
    // The link is the whole point of these emails; locally there's no inbox, so it goes to the log.
    console.info(`[email] to ${email.to}: ${email.subject}${email.link ? `\n[email] ${email.link.url}` : ""}`);
    return;
  }
  const body = JSON.stringify({ from: FROM(), to: [email.to], subject: email.subject, text: textWithLink(email), html: html(email), ...(email.headers ? { headers: email.headers } : {}) });
  // Resend allows a few requests a second; a burst of sign-ups gets 429. Wait as it asks and try again, so the email
  // check isn't silently lost (found in the TAL-19 load test). Server errors get the same few retries.
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(standIn ? standInUrl("/resend/emails") : "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body,
    });
    if (res.ok) {
      health().okAt = Date.now();
      return;
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt < RETRIES) {
      await sleep(retryDelayMs(res.headers.get("retry-after"), attempt));
      continue;
    }
    // Never log the address or the link: the status says enough to find the problem.
    console.error(`[email] Resend refused an email: HTTP ${res.status}${attempt ? ` after ${attempt + 1} tries` : ""}`);
    health().failedAt = Date.now();
    throw new Error("The email could not be sent. Try again in a minute.");
  }
}

const RETRIES = 5;

/**
 * Whether the site's own direct sends are failing (the fallback when the email queue can't be reached), for pages that just asked for an email (check-email, a sign-in that needs
 * the email check, the password reset): the last send failed, within the last few minutes, and none has worked since.
 * It is about the email service, never about one address, so it can't tell anyone whether an account exists (TAL-62).
 * Kept on globalThis so every route in this server process shares it.
 */
const DOWN_FOR_MS = 10 * 60 * 1000;
function health(): { okAt: number; failedAt: number } {
  const g = globalThis as { __talkEmailHealth?: { okAt: number; failedAt: number } };
  return (g.__talkEmailHealth ??= { okAt: 0, failedAt: 0 });
}
export function emailDown(now = Date.now()): boolean {
  const h = health();
  return h.failedAt > h.okAt && now - h.failedAt < DOWN_FOR_MS;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** How long to wait before trying again: Resend's Retry-After (seconds) when it gives one, else a growing pause with jitter. */
export function retryDelayMs(retryAfter: string | null, attempt: number): number {
  const s = Number(retryAfter);
  if (retryAfter && Number.isFinite(s) && s >= 0) return Math.min(s * 1000, 10_000) + Math.floor(Math.random() * 250);
  return Math.min(500 * 2 ** attempt, 8_000) + Math.floor(Math.random() * 250);
}

function textWithLink(e: Email) {
  const main = e.link ? `${e.text}\n\n${e.link.label}: ${e.link.url}\n` : e.text;
  return e.footer ? `${main}\n--\n${e.footer.text}\n${e.footer.link.label}: ${e.footer.link.url}\n` : main;
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Black and white, like the site: the wordmark with its one olive dot, the text, one black button. */
export function html(e: Email) {
  const paragraphs = e.text
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 16px">${escape(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
  const button = e.link
    ? `<p style="margin:24px 0"><a href="${escape(e.link.url)}" style="display:inline-block;background:#292929;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:7px;font-weight:500">${escape(e.link.label)}</a></p>
<p style="margin:0 0 16px;color:#74716c;font-size:14px">Or open this address: <br><span style="word-break:break-all">${escape(e.link.url)}</span></p>`
    : "";
  const footer = e.footer
    ? `<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid #e6e3da;color:#74716c;font-size:13px">${escape(e.footer.text)} <a href="${escape(e.footer.link.url)}" style="color:#74716c;text-decoration:underline">${escape(e.footer.link.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#fbfaf6;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#292929;font-size:16px;line-height:1.5">
<div style="max-width:480px;margin:0 auto;padding:32px 24px">
<p style="margin:0 0 24px;font-size:28px;font-weight:700;letter-spacing:-0.06em">talk<span style="color:#626744">.</span></p>
${paragraphs}${button}${footer}
</div></body></html>`;
}
