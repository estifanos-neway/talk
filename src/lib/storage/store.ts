import fs from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
  NotFound,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * One interface over the audio store. Production uses an S3-compatible service (Garage, self-hosted next to the app);
 * with no S3_ENDPOINT set, a folder on disk stands in, so development and the current site keep working.
 * Kept free of Next.js imports so scripts and tests can use it directly.
 */
export interface StoredObject {
  key: string;
  size: number;
  lastModified: Date;
}

export interface Store {
  readonly kind: "s3" | "files";
  put(key: string, body: Buffer | Uint8Array, contentType: string): Promise<void>;
  /** The object's bytes, or null if it doesn't exist. */
  get(key: string): Promise<{ body: Buffer; lastModified: Date } | null>;
  head(key: string): Promise<StoredObject | null>;
  delete(key: string): Promise<void>;
  /** Every object under a prefix, oldest listing order first. */
  list(prefix: string): Promise<StoredObject[]>;
  /** The names of the folders directly under a prefix ending in "/", e.g. the user ids under "users/". */
  folders(prefix: string): Promise<string[]>;
  /** Deletes every object under a prefix. Returns how many were deleted. */
  deletePrefix(prefix: string): Promise<number>;
  /** A link the browser can fetch directly for `seconds`, or null when the store has no public address. */
  signedUrl(key: string, seconds: number, contentType: string): Promise<string | null>;
}

export interface S3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Address browsers use to reach the store, for signed links. Optional. */
  publicEndpoint?: string;
}

export function s3ConfigFromEnv(env: NodeJS.ProcessEnv = process.env): S3Config | null {
  if (!env.S3_ENDPOINT) return null;
  const missing = ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"].filter((k) => !env[k]);
  if (missing.length) throw new Error(`S3_ENDPOINT is set but ${missing.join(", ")} ${missing.length > 1 ? "are" : "is"} missing.`);
  return {
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION || "garage",
    bucket: env.S3_BUCKET!,
    accessKeyId: env.S3_ACCESS_KEY_ID!,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
    publicEndpoint: env.S3_PUBLIC_ENDPOINT || undefined,
  };
}

const isMissing = (err: unknown) =>
  err instanceof NoSuchKey || err instanceof NotFound || (err instanceof S3ServiceException && err.$metadata?.httpStatusCode === 404);

export function s3Store(config: S3Config): Store {
  const client = (endpoint: string) =>
    new S3Client({
      endpoint,
      region: config.region,
      forcePathStyle: true,
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
      // Only send checksums where S3 requires them: keeps us compatible with any S3-style store.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  const s3 = client(config.endpoint);
  const publicS3 = config.publicEndpoint ? client(config.publicEndpoint) : null;
  const Bucket = config.bucket;

  async function list(prefix: string): Promise<StoredObject[]> {
    const out: StoredObject[] = [];
    let ContinuationToken: string | undefined;
    do {
      const res = await s3.send(new ListObjectsV2Command({ Bucket, Prefix: prefix, ContinuationToken }));
      for (const o of res.Contents ?? []) if (o.Key) out.push({ key: o.Key, size: o.Size ?? 0, lastModified: o.LastModified ?? new Date(0) });
      ContinuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
    } while (ContinuationToken);
    return out;
  }

  return {
    kind: "s3",
    async put(key, body, contentType) {
      await s3.send(new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType }));
    },
    async get(key) {
      try {
        const res = await s3.send(new GetObjectCommand({ Bucket, Key: key }));
        return { body: Buffer.from(await res.Body!.transformToByteArray()), lastModified: res.LastModified ?? new Date(0) };
      } catch (err) {
        if (isMissing(err)) return null;
        throw err;
      }
    },
    async head(key) {
      try {
        const res = await s3.send(new HeadObjectCommand({ Bucket, Key: key }));
        return { key, size: res.ContentLength ?? 0, lastModified: res.LastModified ?? new Date(0) };
      } catch (err) {
        if (isMissing(err)) return null;
        throw err;
      }
    },
    async delete(key) {
      await s3.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },
    list,
    async folders(prefix) {
      const out: string[] = [];
      let ContinuationToken: string | undefined;
      do {
        const res = await s3.send(new ListObjectsV2Command({ Bucket, Prefix: prefix, Delimiter: "/", ContinuationToken }));
        for (const p of res.CommonPrefixes ?? []) if (p.Prefix) out.push(p.Prefix.slice(prefix.length, -1));
        ContinuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
      } while (ContinuationToken);
      return out;
    },
    async deletePrefix(prefix) {
      if (!prefix.endsWith("/")) throw new Error("Only whole folders can be deleted.");
      const keys = (await list(prefix)).map((o) => o.key);
      for (let i = 0; i < keys.length; i += 1000) {
        const res = await s3.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true } }));
        if (res.Errors?.length) throw new Error(`Couldn't delete ${res.Errors.length} file(s) under ${prefix}.`);
      }
      return keys.length;
    },
    async signedUrl(key, seconds, contentType) {
      if (!publicS3) return null;
      return getSignedUrl(publicS3, new GetObjectCommand({ Bucket, Key: key, ResponseContentType: contentType, ResponseCacheControl: "private, max-age=300" }), {
        expiresIn: seconds,
      });
    },
  };
}

/** A folder standing in for the store. Keys map to files under `root`; refuses anything that would escape it. */
export function fileStore(root: string): Store {
  const file = (key: string) => {
    const p = path.resolve(root, key);
    if (!p.startsWith(path.resolve(root) + path.sep)) throw new Error("Invalid storage key.");
    return p;
  };

  async function walk(dir: string, out: StoredObject[]) {
    let entries: import("node:fs").Dirent[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) await walk(p, out);
      else if (e.isFile()) {
        const st = await fs.stat(p);
        out.push({ key: path.relative(root, p).split(path.sep).join("/"), size: st.size, lastModified: st.mtime });
      }
    }
  }

  async function list(prefix: string): Promise<StoredObject[]> {
    // Walk from the deepest folder in the prefix, then filter by the full prefix.
    const dir = prefix.includes("/") ? prefix.slice(0, prefix.lastIndexOf("/")) : "";
    const out: StoredObject[] = [];
    await walk(dir ? file(dir) : path.resolve(root), out);
    return out.filter((o) => o.key.startsWith(prefix)).sort((a, b) => a.key.localeCompare(b.key));
  }

  return {
    kind: "files",
    async put(key, body) {
      const p = file(key);
      await fs.mkdir(path.dirname(p), { recursive: true });
      await fs.writeFile(p, body);
    },
    async get(key) {
      try {
        const p = file(key);
        const [body, st] = await Promise.all([fs.readFile(p), fs.stat(p)]);
        return { body, lastModified: st.mtime };
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw err;
      }
    },
    async head(key) {
      try {
        const st = await fs.stat(file(key));
        return st.isFile() ? { key, size: st.size, lastModified: st.mtime } : null;
      } catch {
        return null;
      }
    },
    async delete(key) {
      await fs.rm(file(key), { force: true });
    },
    list,
    async folders(prefix) {
      try {
        const entries = await fs.readdir(file(prefix), { withFileTypes: true });
        return entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
      } catch {
        return [];
      }
    },
    async deletePrefix(prefix) {
      if (!prefix.endsWith("/")) throw new Error("Only whole folders can be deleted.");
      const found = await list(prefix);
      await fs.rm(file(prefix), { recursive: true, force: true });
      return found.length;
    },
    async signedUrl() {
      return null;
    },
  };
}
