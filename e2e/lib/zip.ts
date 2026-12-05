/** Reads the entries of a stored (uncompressed) ZIP, the kind "Download my data" makes (src/lib/zip.ts). */
export function readStoredZip(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  let at = 0;
  while (at + 30 <= buf.length && buf.readUInt32LE(at) === 0x04034b50) {
    const method = buf.readUInt16LE(at + 8);
    const size = buf.readUInt32LE(at + 18);
    const nameLen = buf.readUInt16LE(at + 26);
    const extraLen = buf.readUInt16LE(at + 28);
    const name = buf.toString("utf8", at + 30, at + 30 + nameLen);
    const start = at + 30 + nameLen + extraLen;
    if (method !== 0) throw new Error(`${name} is compressed (method ${method}); expected stored entries.`);
    out.set(name, buf.subarray(start, start + size));
    at = start + size;
  }
  return out;
}
