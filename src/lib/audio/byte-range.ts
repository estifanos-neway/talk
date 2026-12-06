/**
 * Answers a request for a whole audio file in the way every browser can play: with byte ranges.
 *
 * Safari (iPhone, iPad, Mac) asks for media in pieces ("Range: bytes=0-1", then the rest) and needs a 206 answer with
 * Content-Range to know the file's length. Given a plain 200 instead, it plays the sound but never learns where it
 * ends, so the clip never reports "ended" and the play button stays on pause. Chrome copes either way, which is why
 * this went unseen. Every audio route sends its bytes through here.
 */
export function bytesResponse(request: Request | undefined, bytes: Uint8Array<ArrayBuffer>, contentType: string, cacheControl: string): Response {
  const size = bytes.byteLength;
  const base = { "Content-Type": contentType, "Cache-Control": cacheControl, "Accept-Ranges": "bytes" };
  const header = request?.headers.get("range");
  if (!header) return new Response(bytes, { headers: { ...base, "Content-Length": String(size) } });

  const range = parseRange(header, size);
  if (range === "ignore") return new Response(bytes, { headers: { ...base, "Content-Length": String(size) } });
  if (range === "unsatisfiable") return new Response(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${size}` } });
  const [start, end] = range;
  return new Response(bytes.slice(start, end + 1), {
    status: 206,
    headers: { ...base, "Content-Length": String(end - start + 1), "Content-Range": `bytes ${start}-${end}/${size}` },
  });
}

/**
 * One range from a Range header, as [first, last] byte (inclusive). Several ranges or an unknown unit are ignored
 * (the whole file is sent, which the standard allows); a range past the end is unsatisfiable.
 */
export function parseRange(header: string, size: number): [number, number] | "ignore" | "unsatisfiable" {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return "ignore";
  if (m[1] === "") {
    // The last n bytes.
    const n = Number(m[2]);
    if (n === 0 || size === 0) return "unsatisfiable";
    return [Math.max(0, size - n), size - 1];
  }
  const start = Number(m[1]);
  const end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start >= size || end < start) return "unsatisfiable";
  return [start, end];
}
