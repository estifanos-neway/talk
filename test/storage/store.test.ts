import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileStore, s3ConfigFromEnv, s3Store, type Store } from "@/lib/storage/store";
import { clipKey, InvalidIdError, setStore, uploadKey, userPrefix, wordClipKey, cacheKey, ttsKey, deleteUserAudio, listUserAudio, userAudioBytes, audioResponse } from "@/lib/storage";
import { deletePendingAudio, hasPendingAudio, loadPendingAudio, PENDING_MAX_AGE_MS, savePendingAudio, sweepExpiredUploads, waitingUploadIds } from "@/lib/pending-audio";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "talk-store-"));
const s3 = s3ConfigFromEnv();
const run = crypto.randomBytes(4).toString("hex"); // keeps runs apart on a shared bucket

const stores: [string, () => Store][] = [["files", () => fileStore(tmp)]];
if (s3) stores.push(["s3", () => s3Store(s3)]);
else console.warn("S3_ENDPOINT not set: testing the folder store only.");

afterAll(() => {
  setStore(null);
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("keys", () => {
  it("puts everything a user owns under one prefix", () => {
    expect(clipKey("u_1", "s-1", 3)).toBe("users/u_1/clips/s-1/3.mp3");
    expect(wordClipKey("u_1", "s-1", 0)).toBe("users/u_1/clips/s-1/w0.mp3");
    expect(uploadKey("u_1", "s-1")).toBe("users/u_1/uploads/s-1.pcm");
    for (const k of [clipKey("u_1", "s", 1), wordClipKey("u_1", "s", 1), uploadKey("u_1", "s")]) expect(k.startsWith(userPrefix("u_1"))).toBe(true);
  });

  it("accepts Better Auth ids and uuids", () => {
    expect(() => userPrefix("Zx8_kQ2-abcdEFGHijklMNOPqrstUVWX")).not.toThrow();
    expect(() => userPrefix(crypto.randomUUID())).not.toThrow();
  });

  it("refuses ids that could escape their folder", () => {
    for (const bad of ["", "../x", "a/b", "a.b", "x".repeat(65), "owner\n"]) {
      expect(() => userPrefix(bad)).toThrow(InvalidIdError);
      expect(() => uploadKey("owner", bad)).toThrow(InvalidIdError);
    }
    expect(() => clipKey("owner", "s", -1)).toThrow(InvalidIdError);
    expect(() => clipKey("owner", "s", 1.5)).toThrow(InvalidIdError);
    expect(() => cacheKey("Bad NS", "abcd1234")).toThrow(InvalidIdError);
    expect(() => ttsKey("../../etc")).toThrow(InvalidIdError);
  });
});

describe.each(stores)("%s store", (_name, make) => {
  let s: Store;
  const a = `a${run}`;
  const b = `b${run}`;
  beforeAll(() => {
    s = make();
    setStore(s);
  });
  afterAll(async () => {
    await s.deletePrefix(userPrefix(a));
    await s.deletePrefix(userPrefix(b));
  });

  it("stores, reads, lists and deletes", async () => {
    const key = clipKey(a, "s1", 0);
    expect(await s.get(key)).toBeNull();
    expect(await s.head(key)).toBeNull();
    await s.put(key, Buffer.from("mp3-bytes"), "audio/mpeg");
    const got = await s.get(key);
    expect(got?.body.toString()).toBe("mp3-bytes");
    expect((await s.head(key))?.size).toBe(9);
    expect((await s.list(userPrefix(a))).map((o) => o.key)).toEqual([key]);
    await s.delete(key);
    expect(await s.get(key)).toBeNull();
    await s.delete(key); // deleting twice is fine
  });

  it("lists, totals and deletes one user's audio in one step, leaving others alone", async () => {
    await s.put(clipKey(a, "s1", 0), Buffer.alloc(10), "audio/mpeg");
    await s.put(wordClipKey(a, "s2", 1), Buffer.alloc(20), "audio/mpeg");
    await s.put(uploadKey(a, "s3"), Buffer.alloc(30), "application/octet-stream");
    await s.put(clipKey(b, "s1", 0), Buffer.alloc(5), "audio/mpeg");

    expect((await listUserAudio(a)).length).toBe(3);
    expect(await userAudioBytes(a)).toBe(60);
    expect(await s.folders("users/")).toEqual(expect.arrayContaining([a, b]));

    expect(await deleteUserAudio(a)).toBe(3);
    expect(await listUserAudio(a)).toEqual([]);
    expect((await listUserAudio(b)).length).toBe(1);
  });

  it("refuses to delete a partial prefix", async () => {
    await expect(s.deletePrefix(`users/${a}`)).rejects.toThrow();
  });

  it("keeps waiting uploads for 24 hours, then treats them as gone and sweeps them", async () => {
    const pcm = Buffer.from([1, 2, 3, 4]);
    await savePendingAudio(a, "up1", pcm);
    await savePendingAudio(b, "up2", pcm);
    expect(await hasPendingAudio(a, "up1")).toBe(true);
    expect((await loadPendingAudio(a, "up1"))?.equals(pcm)).toBe(true);
    expect([...(await waitingUploadIds(a))]).toEqual(["up1"]);

    const later = Date.now() + PENDING_MAX_AGE_MS + 60_000;
    expect(await hasPendingAudio(a, "up1", later)).toBe(false);
    expect(await waitingUploadIds(a, later)).toEqual(new Set());
    expect(await loadPendingAudio(a, "up1", later)).toBeNull(); // and it's deleted on sight
    expect(await s.head(uploadKey(a, "up1"))).toBeNull();

    expect(await sweepExpiredUploads(later)).toBeGreaterThanOrEqual(1);
    expect(await s.head(uploadKey(b, "up2"))).toBeNull();
  });

  it("deletes an upload after analysis", async () => {
    await savePendingAudio(a, "up3", Buffer.from([9]));
    await deletePendingAudio(a, "up3");
    expect(await loadPendingAudio(a, "up3")).toBeNull();
  });

  it("serves audio only through the response helper, as bytes or a short-lived link", async () => {
    const key = clipKey(a, "s9", 2);
    expect((await audioResponse(new Request("http://t/"), key, "audio/mpeg")).status).toBe(404);
    await s.put(key, Buffer.from("clip"), "audio/mpeg");
    const res = await audioResponse(new Request("http://t/"), key, "audio/mpeg");
    if (res.status === 302) {
      const url = new URL(res.headers.get("Location")!);
      expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
      const fetched = await fetch(url);
      expect(fetched.status).toBe(200);
      expect(await fetched.text()).toBe("clip");
      // Without the signature the same file is private.
      const bare = await fetch(`${url.origin}${url.pathname}`);
      expect(bare.status).toBe(403);
    } else {
      expect(res.status).toBe(200);
      expect(await res.text()).toBe("clip");
      // Safari asks for pieces and needs a 206 to find the clip's end.
      const part = await audioResponse(new Request("http://t/", { headers: { Range: "bytes=0-1" } }), key, "audio/mpeg");
      expect(part.status).toBe(206);
      expect(part.headers.get("Content-Range")).toBe("bytes 0-1/4");
      expect(await part.text()).toBe("cl");
    }
  });
});

describe("folder store", () => {
  it("never writes outside its folder", async () => {
    const s = fileStore(tmp);
    await expect(s.put("../escape.txt", Buffer.from("x"), "text/plain")).rejects.toThrow();
  });
});
