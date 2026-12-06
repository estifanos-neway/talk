import { describe, expect, it } from "vitest";
import { bytesResponse, parseRange } from "@/lib/audio/byte-range";

const bytes = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
const get = (range?: string) => bytesResponse(new Request("http://t/", { headers: range ? { Range: range } : {} }), bytes, "audio/mpeg", "no-store");

describe("audio in byte ranges (Safari needs them to find a clip's end)", () => {
  it("sends the whole file with its length and says ranges work", async () => {
    const res = get();
    expect(res.status).toBe(200);
    expect(res.headers.get("Accept-Ranges")).toBe("bytes");
    expect(res.headers.get("Content-Length")).toBe("10");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
  });

  it("answers Safari's first probe (bytes=0-1) with a 206 and the full size", async () => {
    const res = get("bytes=0-1");
    expect(res.status).toBe(206);
    expect(res.headers.get("Content-Range")).toBe("bytes 0-1/10");
    expect(res.headers.get("Content-Length")).toBe("2");
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([0, 1]);
  });

  it("handles open and suffix ranges, and clamps past the end", async () => {
    expect(get("bytes=7-").headers.get("Content-Range")).toBe("bytes 7-9/10");
    expect(get("bytes=-3").headers.get("Content-Range")).toBe("bytes 7-9/10");
    expect(get("bytes=5-99").headers.get("Content-Range")).toBe("bytes 5-9/10");
  });

  it("refuses a range past the end and ignores ones it doesn't understand", () => {
    expect(get("bytes=10-").status).toBe(416);
    expect(get("bytes=10-").headers.get("Content-Range")).toBe("bytes */10");
    expect(get("bytes=0-1,4-5").status).toBe(200);
    expect(parseRange("items=0-1", 10)).toBe("ignore");
    expect(parseRange("bytes=-0", 10)).toBe("unsatisfiable");
  });
});
