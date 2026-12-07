import crypto from "node:crypto";

/**
 * Where a request comes from, for the guest limits: a one-way hash of the caller's network (the first three parts
 * of an IPv4 address, the first four groups of an IPv6 one) and, from the phone apps, a one-way hash of the phone's
 * ID. The address and the phone's ID themselves are never stored by the limits.
 */
export interface Meter {
  network: string | null;
  /** Only from the iPhone and Android apps (cookie `talk_device`, set by the app's native code). */
  device?: string | null;
}

/**
 * The cookie the phone apps set before the site loads: an ID that stays the same when the app is deleted and
 * installed again (iPhone: a random ID kept in the keychain; Android: the system's ANDROID_ID), already hashed on the
 * phone. Websites never set it. See mobile/README.md.
 */
export const DEVICE_COOKIE = "talk_device";

/** The phone app's device ID from the request's cookies, or null. Only plain letters, digits, - and _. */
export function deviceId(headers: Headers): string | null {
  const cookie = headers.get("cookie");
  if (!cookie) return null;
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name !== DEVICE_COOKIE) continue;
    const value = rest.join("=").trim();
    return /^[A-Za-z0-9_-]{16,128}$/.test(value) ? value : null;
  }
  return null;
}

/** The caller's address. Caddy replaces X-Forwarded-For with the real client address, so its first entry is trusted. */
export function clientIp(headers: Headers): string | null {
  return headers.get("x-forwarded-for")?.split(",")[0].trim() || headers.get("x-real-ip")?.trim() || null;
}

/** The network part of an address, as text: "203.0.113." or "2001:db8:1:2:". Null when it can't be read. */
export function networkPrefix(ip: string | null): string | null {
  if (!ip) return null;
  const v4 = ip.replace(/^::ffff:/i, "");
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v4)) return v4.split(".").slice(0, 3).join(".") + ".";
  if (!ip.includes(":")) return null;
  const groups = expandIPv6(ip);
  return groups ? groups.slice(0, 4).join(":") + ":" : null;
}

function expandIPv6(ip: string): string[] | null {
  const clean = ip.split("%")[0];
  const [head, tail] = clean.split("::");
  if (clean.split("::").length > 2) return null;
  const h = head ? head.split(":") : [];
  const t = tail !== undefined ? (tail ? tail.split(":") : []) : [];
  const missing = 8 - h.length - t.length;
  if (tail === undefined ? h.length !== 8 : missing < 0) return null;
  const all = [...h, ...Array(tail === undefined ? 0 : missing).fill("0"), ...t];
  if (!all.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return null;
  return all.map((g) => g.toLowerCase().replace(/^0+(?=.)/, ""));
}

const secret = () => process.env.BETTER_AUTH_SECRET || process.env.TALK_SESSION_SECRET || "talk-development-secret-not-for-production";

export function hashNetwork(prefix: string | null): string | null {
  if (!prefix) return null;
  return crypto.createHmac("sha256", secret()).update(`network:${prefix}`).digest("base64url").slice(0, 22);
}

export function hashDevice(id: string | null): string | null {
  if (!id) return null;
  return crypto.createHmac("sha256", secret()).update(`device:${id}`).digest("base64url").slice(0, 22);
}

export function meterFrom(headers: Headers): Meter {
  return { network: hashNetwork(networkPrefix(clientIp(headers))), device: hashDevice(deviceId(headers)) };
}
