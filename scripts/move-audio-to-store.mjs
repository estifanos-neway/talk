// Copies audio from the old folders in the data dir into the audio store, for the built-in user. Copies only: the old
// files stay where they are (delete them by hand once the new site has been checked). Safe to re-run: skips files the
// store already has.
//
//   <data dir>/clips/<session>/<n>.mp3 and w<n>.mp3  ->  users/<user>/clips/<session>/...
//   <data dir>/tts/<hash>.mp3                         ->  shared/tts/<hash>.mp3
//
// Usage: node scripts/move-audio-to-store.mjs [--dry-run]
// Env: TALK_DATA_DIR (default ~/.talk); TALK_USER_ID (default "owner"); S3_* as for the app. Without S3_ENDPOINT the
// target is <data dir>/store, the folder the app uses when no S3 store is set up.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const dry = process.argv.includes("--dry-run");
const dataDir = path.resolve(process.env.TALK_DATA_DIR || path.join(os.homedir(), ".talk"));
const userId = process.env.TALK_USER_ID || "owner";
const ID = /^[A-Za-z0-9_-]{1,64}$/;
if (!ID.test(userId)) throw new Error("TALK_USER_ID is not a valid id.");

const s3 = process.env.S3_ENDPOINT
  ? new S3Client({
      endpoint: process.env.S3_ENDPOINT,
      region: process.env.S3_REGION || "garage",
      forcePathStyle: true,
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY },
      requestChecksumCalculation: "WHEN_REQUIRED",
    })
  : null;
const Bucket = process.env.S3_BUCKET;
const storeDir = path.join(dataDir, "store");

async function exists(key) {
  if (!s3) return fs.existsSync(path.join(storeDir, key));
  try {
    await s3.send(new HeadObjectCommand({ Bucket, Key: key }));
    return true;
  } catch (err) {
    if (err?.$metadata?.httpStatusCode === 404) return false;
    throw err;
  }
}

async function put(key, file) {
  const body = fs.readFileSync(file);
  if (!s3) {
    fs.mkdirSync(path.dirname(path.join(storeDir, key)), { recursive: true });
    fs.writeFileSync(path.join(storeDir, key), body);
  } else await s3.send(new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: "audio/mpeg" }));
}

const jobs = [];
const clipsDir = path.join(dataDir, "clips");
if (fs.existsSync(clipsDir)) {
  for (const session of fs.readdirSync(clipsDir)) {
    if (!ID.test(session)) continue;
    for (const name of fs.readdirSync(path.join(clipsDir, session))) {
      if (/^w?\d{1,4}\.mp3$/.test(name)) jobs.push([path.join(clipsDir, session, name), `users/${userId}/clips/${session}/${name}`]);
    }
  }
}
const ttsDir = path.join(dataDir, "tts");
if (fs.existsSync(ttsDir)) {
  for (const name of fs.readdirSync(ttsDir)) if (/^[a-f0-9]{8,64}\.mp3$/.test(name)) jobs.push([path.join(ttsDir, name), `shared/tts/${name}`]);
}

let copied = 0;
let skipped = 0;
for (const [file, key] of jobs) {
  if (await exists(key)) {
    skipped++;
    continue;
  }
  if (!dry) await put(key, file);
  copied++;
}
console.log(`${dry ? "Would copy" : "Copied"} ${copied} file(s) to ${s3 ? `bucket ${Bucket}` : storeDir}; ${skipped} already there. Old files untouched.`);
