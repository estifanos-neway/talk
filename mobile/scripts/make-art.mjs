// Makes the app icon (the site's home-screen icon) and splash screen (the painting and wordmark), for @capacitor/assets:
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

// Icon: the same plain mark as the site's home-screen icon (public/icons/talk-app-icon.svg): "talk" in ink on
// warm white with the small olive dot. iOS rounds the corners itself.
const siteIcon = path.join(here, "..", "..", "public", "icons", "talk-app-icon.svg");
await sharp(siteIcon, { density: 300 }).resize(1024, 1024).flatten({ background: PAPER }).png().toFile(out("icon-only.png"));

// Android adaptive icon: warm white behind, the mark in front, shrunk to sit inside the safe middle.
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: PAPER } }).png().toFile(out("icon-background.png"));
const fgMark = await sharp(siteIcon, { density: 300 }).resize(640, 640).png().toBuffer();
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: fgMark, top: 192, left: 192 }])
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
