/**
 * Where each kind of audio lives in the store. Everything a person owns sits under `users/<userId>/`, so their audio
 * can be listed, exported or deleted with one prefix. Keys are derived from ids alone: the database stores no paths.
 *
 *   users/<userId>/clips/<sessionId>/<n>.mp3     their voice around moment n of a recording
 *   users/<userId>/clips/<sessionId>/w<n>.mp3    single-word clips for the accent check
 *   users/<userId>/uploads/<sessionId>.pcm       an upload waiting for "Which voice is yours?" (24 hours at most)
 *   users/<userId>/queue/<sessionId>/<track>.pcm a recording waiting for (or in) analysis: mic, others or mixed
 *                                                (deleted when the analysis ends, 24 hours at most)
 *   cache/<namespace>/<hash>.json                development cache of speech and AI results (ANALYSIS_CACHE=1)
 *   shared/tts/<hash>.mp3                        spoken example sentences, the same for everyone
 */

/** User ids are opaque, URL-safe strings (Better Auth's default), uuids fit too. Session ids follow the same rule. */
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export class InvalidIdError extends Error {}

function id(kind: string, value: string): string {
  if (!ID.test(value)) throw new InvalidIdError(`Invalid ${kind} id.`);
  return value;
}

const index = (n: number) => {
  if (!Number.isInteger(n) || n < 0 || n > 9999) throw new InvalidIdError("Invalid clip number.");
  return n;
};

export const isValidId = (value: string) => ID.test(value);

export const userPrefix = (userId: string) => `users/${id("user", userId)}/`;
export const uploadsPrefix = (userId: string) => `${userPrefix(userId)}uploads/`;
export const sessionClipsPrefix = (userId: string, sessionId: string) => `${userPrefix(userId)}clips/${id("session", sessionId)}/`;

export const clipKey = (userId: string, sessionId: string, n: number) => `${sessionClipsPrefix(userId, sessionId)}${index(n)}.mp3`;
export const wordClipKey = (userId: string, sessionId: string, n: number) => `${sessionClipsPrefix(userId, sessionId)}w${index(n)}.mp3`;
export const queuePrefix = (userId: string) => `${userPrefix(userId)}queue/`;
export const queuedAudioPrefix = (userId: string, sessionId: string) => `${queuePrefix(userId)}${id("session", sessionId)}/`;
export type QueuedTrack = "mic" | "others" | "mixed";
export const queuedAudioKey = (userId: string, sessionId: string, track: QueuedTrack) => `${queuedAudioPrefix(userId, sessionId)}${track}.pcm`;
export const uploadKey = (userId: string, sessionId: string) => `${uploadsPrefix(userId)}${id("session", sessionId)}.pcm`;

const HASH = /^[a-f0-9]{8,64}$/;
const NAMESPACE = /^[a-z0-9-]{1,40}$/;

export function cacheKey(namespace: string, hash: string): string {
  if (!NAMESPACE.test(namespace) || !HASH.test(hash)) throw new InvalidIdError("Invalid cache key.");
  return `cache/${namespace}/${hash}.json`;
}

export function ttsKey(hash: string): string {
  if (!HASH.test(hash)) throw new InvalidIdError("Invalid speech key.");
  return `shared/tts/${hash}.mp3`;
}
