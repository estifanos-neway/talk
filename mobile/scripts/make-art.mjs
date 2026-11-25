// Makes the app icon and splash screen from the web app's painting and wordmark, for @capacitor/assets:
//   assets/icon-only.png, icon-foreground.png, icon-background.png (1024²), splash.png, splash-dark.png (2732²).
// Run with `npm run assets` (which then generates every iOS and Android size).
import sharp from "sharp";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = (f) => path.join(here, "..", "assets", f);
const painting = path.join(here, "painting.png"); // 1024×1536: sky above, golden fields below
const wordmark = path.join(here, "wordmark.png");
const PAPER = { r: 251, g: 250, b: 246, alpha: 1 };

// A square of the painting around the horizon: sky, hills and the first of the fields.
const square = (size) => sharp(painting).extract({ left: 0, top: 380, width: 1024, height: 1024 }).resize(size, size).png().toBuffer();
const mark = (width) => sharp(wordmark).resize({ width }).png().toBuffer();

// Icon: the painting with the wordmark on a warm-white band across the sky.
const band = await sharp({ create: { width: 1024, height: 300, channels: 4, background: PAPER } }).png().toBuffer();
const iconMark = await mark(560);
const iconMarkMeta = await sharp(iconMark).metadata();
await sharp(await square(1024))
  .composite([
    { input: band, top: 362, left: 0 },
    { input: iconMark, top: 362 + Math.round((300 - iconMarkMeta.height) / 2) + 12, left: Math.round((1024 - iconMarkMeta.width) / 2) },
  ])
  .toFile(out("icon-only.png"));

// Android adaptive icon: the painting behind, the band and wordmark in front (inside the safe middle).
await sharp(await square(1024)).toFile(out("icon-background.png"));
const fgMark = await mark(440);
const fgMeta = await sharp(fgMark).metadata();
const fgBand = await sharp({ create: { width: 1024, height: 240, channels: 4, background: PAPER } }).png().toBuffer();
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([
    { input: fgBand, top: 392, left: 0 },
    { input: fgMark, top: 392 + Math.round((240 - fgMeta.height) / 2) + 10, left: Math.round((1024 - fgMeta.width) / 2) },
  ])
  .png()
  .toFile(out("icon-foreground.png"));

// Splash: warm white, the painting framed in white like a gallery print, the wordmark above it.
const S = 2732;
const frame = 1100;
const framed = await sharp(await square(frame - 60))
  .extend({ top: 30, bottom: 30, left: 30, right: 30, background: { r: 255, g: 255, b: 255, alpha: 1 } })
  .png()
  .toBuffer();
const splashMark = await mark(520);
const smMeta = await sharp(splashMark).metadata();
const top = Math.round((S - frame) / 2) + 120;
const splash = sharp({ create: { width: S, height: S, channels: 4, background: PAPER } }).composite([
  { input: splashMark, top: top - smMeta.height - 60, left: Math.round((S - smMeta.width) / 2) },
  { input: framed, top, left: Math.round((S - frame) / 2) },
]);
await splash.clone().png().toFile(out("splash.png"));
await splash.clone().png().toFile(out("splash-dark.png")); // the app is light-only, like the web app
console.log("Made icon and splash art in assets/");
