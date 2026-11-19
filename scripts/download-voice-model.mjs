#!/usr/bin/env node
// Downloads the speaker-recognition model (WeSpeaker ResNet34, ~26 MB) used to recognise the user's voice.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadEnv } from "./env.mjs";

loadEnv();
const dataDir = path.resolve(process.env.TALK_DATA_DIR || path.join(os.homedir(), ".talk"));
const target = path.resolve(process.env.VOICE_MODEL_PATH || path.join(dataDir, "models", "wespeaker_en_voxceleb_resnet34.onnx"));
const url = "https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/wespeaker_en_voxceleb_resnet34.onnx";
if (fs.existsSync(target)) {
  console.log(`Already downloaded: ${target}`);
  process.exit(0);
}
fs.mkdirSync(path.dirname(target), { recursive: true });
const res = await fetch(url);
if (!res.ok) throw new Error(`Download failed: ${res.status}`);
fs.writeFileSync(target, Buffer.from(await res.arrayBuffer()));
console.log(`Saved ${target} (${(fs.statSync(target).size / 1e6).toFixed(1)} MB). Restart the server to enable voice recognition.`);
