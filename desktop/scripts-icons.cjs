// Generates the tray icons (PNG) without any image dependencies. Run: node scripts-icons.cjs
const fs = require("node:fs");
const zlib = require("node:zlib");

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, draw) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = draw(x + 0.5, y + 0.5, size);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
// Three rounded bars (the Talk logo) in a 16-unit grid.
const BARS = [{ x: 2, y: 5.5, w: 3, h: 5 }, { x: 6.5, y: 2.5, w: 3, h: 11 }, { x: 11, y: 4, w: 3, h: 8 }];
function inBar(px, py, s) {
  const u = px / s * 16, v = py / s * 16;
  return BARS.some((b) => {
    const r = b.w / 2;
    const cx = Math.min(Math.max(u, b.x + r), b.x + b.w - r);
    const cy = Math.min(Math.max(v, b.y + r), b.y + b.h - r);
    return (u - cx) ** 2 + (v - cy) ** 2 <= r * r;
  });
}
function dot(px, py, s) {
  const u = px / s * 16, v = py / s * 16;
  return (u - 12.5) ** 2 + (v - 3.5) ** 2 <= 3.2 ** 2;
}
const out = (name, size, fn) => fs.writeFileSync(`assets/${name}`, png(size, fn));
for (const [suffix, size] of [["", 16], ["@2x", 32]]) {
  // macOS template images: black + alpha, the system recolours them.
  out(`trayTemplate${suffix}.png`, size, (x, y, s) => (inBar(x, y, s) ? [0, 0, 0, 255] : [0, 0, 0, 0]));
  // Coloured versions for Windows/Linux, and the recording state everywhere.
  out(`tray${suffix}.png`, size, (x, y, s) => (inBar(x, y, s) ? [59, 59, 240, 255] : [0, 0, 0, 0]));
  out(`tray-recording${suffix}.png`, size, (x, y, s) => (dot(x, y, s) ? [227, 65, 106, 255] : inBar(x, y, s) ? [59, 59, 240, 255] : [0, 0, 0, 0]));
}
out("icon.png", 256, (x, y, s) => (inBar(x, y, s) ? [59, 59, 240, 255] : [220, 238, 255, 255]));
console.log("icons written");
