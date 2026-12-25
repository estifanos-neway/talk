/**
 * Links in posts often open in the app's own small browser (TikTok, Instagram, ...) instead of Safari or Chrome. Those
 * can refuse the microphone, and Google never signs anyone in there ("disallowed_useragent"). This says whether the
 * page is in one, and makes the link that leaves it. Pure, so it is tested without a browser; see
 * docs/marketing-links.md for what was tested for real.
 *
 * Reddit and others often use the phone's own browser sheet instead (Safari's or Chrome's). That one works like the
 * real browser, looks the same to a site, and is rightly not detected.
 */
export interface InAppBrowser {
  /** What people call the app, or null when only the kind of browser is known. */
  app: string | null;
  os: "ios" | "android" | "other";
}

const APPS: [RegExp, string][] = [
  [/Instagram/i, "Instagram"],
  [/Barcelona/i, "Threads"],
  [/FBAN\/Messenger|FB_IAB\/(MESSENGER|Orca)/i, "Messenger"],
  [/FBAN|FBAV|FB_IAB/, "Facebook"],
  [/musical_ly|BytedanceWebview|TikTok|\btrill/i, "TikTok"],
  [/LinkedInApp/i, "LinkedIn"],
  [/Twitter for|TwitterAndroid/i, "X"],
  [/Snapchat/i, "Snapchat"],
  [/Pinterest\//i, "Pinterest"],
  [/\bReddit\//i, "Reddit"],
  [/\bLine\//, "LINE"],
  [/MicroMessenger/i, "WeChat"],
];

/** `installed`: Talk's own phone app, or Talk added to the home screen. Both are web views too, and both are fine. */
export function inAppBrowser(ua: string, installed = false): InAppBrowser | null {
  if (installed) return null;
  const os = /Android/i.test(ua) ? "android" : /iPhone|iPad|iPod/i.test(ua) ? "ios" : "other";
  const app = APPS.find(([re]) => re.test(ua))?.[1] ?? null;
  if (app) return { app, os };
  // Any other app: Android marks its web views "; wv", and an iPhone app's web view leaves out "Safari/".
  if (os === "android" && /; wv\)/.test(ua)) return { app: null, os };
  if (os === "ios" && /AppleWebKit/.test(ua) && !/Safari\//.test(ua)) return { app: null, os };
  return null;
}

/** In the visitor's browser. Call it from an event or an effect, never while rendering on the server. */
export function currentInAppBrowser(): InAppBrowser | null {
  const w = window as { Capacitor?: { isNativePlatform?: () => boolean } };
  const installed = Boolean(w.Capacitor?.isNativePlatform?.()) || Boolean((navigator as { standalone?: boolean }).standalone) || window.matchMedia("(display-mode: standalone)").matches;
  return inAppBrowser(navigator.userAgent, installed);
}

/** The page to open in the real browser, with the post's label back on it (the label's cookie stays behind in the app). */
export function outsideUrl(origin: string, path: string, label: string | null): string {
  const url = new URL(path, origin);
  if (label) for (const [k, v] of new URLSearchParams(label)) url.searchParams.set(k, v);
  return url.toString();
}

/** Apps known to ignore the links below: there only their own menu, or copying the link, leads out. */
const NO_WAY_OUT: Record<InAppBrowser["os"], string[]> = { ios: ["Instagram", "TikTok", "X", "Snapchat", "WeChat"], android: ["TikTok", "WeChat"], other: [] };

/** A link that opens `url` in the phone's own browser, or null when the app is known to ignore it. */
export function escapeLink(where: InAppBrowser, url: string): string | null {
  if (where.app && NO_WAY_OUT[where.os].includes(where.app)) return null;
  const u = new URL(url);
  const rest = url.slice(u.protocol.length + 2); // "host/path?query"
  const scheme = u.protocol.slice(0, -1);
  if (where.os === "ios") return `x-safari-${scheme}://${rest}`;
  if (where.os === "android") return `intent://${rest}#Intent;scheme=${scheme};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
  return null;
}

export const browserName = (where: InAppBrowser) => (where.os === "ios" ? "Safari" : where.os === "android" ? "Chrome" : "your browser");
