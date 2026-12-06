import "server-only";
import { dataPath } from "../paths";
import { fileStore, s3ConfigFromEnv, s3Store, type Store, type StoredObject } from "./store";
import { userPrefix } from "./keys";
import { bytesResponse } from "../audio/byte-range";

export * from "./keys";
export type { Store, StoredObject } from "./store";

/**
 * The audio store for this server: S3 (Garage) when S3_ENDPOINT is set, otherwise <data dir>/store on disk.
 * Audio is private: the browser only ever gets it through a signed-in route, which hands out a short-lived link.
 */
let current: Store | null = null;

export function store(): Store {
  if (!current) {
    const config = s3ConfigFromEnv();
    current = config ? s3Store(config) : fileStore(dataPath("store"));
  }
  return current;
}

/** For tests: use a specific store. */
export function setStore(s: Store | null) {
  current = s;
}

/** How long a playback link works. Long enough to load and replay a clip, short enough to be useless if shared. */
export const LINK_SECONDS = 300;

/**
 * Answers a signed-in request for one stored audio file: a redirect to a short-lived link when the store has a public
 * address, otherwise the bytes themselves (still private: the route checked who's asking).
 */
export async function audioResponse(request: Request, key: string, contentType: string, notFound = "No audio here."): Promise<Response> {
  const s = store();
  const head = await s.head(key);
  if (!head) return Response.json({ error: notFound }, { status: 404 });
  const url = await s.signedUrl(key, LINK_SECONDS, contentType);
  if (url) return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });
  const obj = await s.get(key);
  if (!obj) return Response.json({ error: notFound }, { status: 404 });
  // In byte ranges: Safari never finds the end of a clip it was sent in one piece (src/lib/audio/byte-range.ts).
  return bytesResponse(request, new Uint8Array(obj.body), contentType, "private, max-age=86400");
}

/** Everything stored for one person (clips and waiting uploads), for export or a storage total. */
export function listUserAudio(userId: string): Promise<StoredObject[]> {
  return store().list(userPrefix(userId));
}

/** Deletes all of one person's audio in one step. Returns how many files were removed. */
export function deleteUserAudio(userId: string): Promise<number> {
  return store().deletePrefix(userPrefix(userId));
}

/** Total bytes of audio one person has stored, for per-user limits. */
export async function userAudioBytes(userId: string): Promise<number> {
  return (await listUserAudio(userId)).reduce((sum, o) => sum + o.size, 0);
}

/**
 * Moves all of one person's audio under another's prefix (a guest's clips into the account they made). Copies each
 * file, then removes the original. Returns how many files moved.
 */
export async function moveUserAudio(fromUserId: string, toUserId: string): Promise<number> {
  if (fromUserId === toUserId) return 0;
  const s = store();
  const from = userPrefix(fromUserId);
  const to = userPrefix(toUserId);
  let moved = 0;
  for (const obj of await s.list(from)) {
    const file = await s.get(obj.key);
    if (!file) continue;
    await s.put(to + obj.key.slice(from.length), file.body, obj.key.endsWith(".mp3") ? "audio/mpeg" : "application/octet-stream");
    await s.delete(obj.key);
    moved++;
  }
  return moved;
}
