import { type Codec, readCodec } from "./versions.js";

export interface Mp4Info {
  url: string;
  width: number;
  height: number;
  size: number;
  codec?: Codec;
}

/** Reads a video's real size and codec from the start of the file. Returns null if there's no such file. */
export async function inspectMp4(url: string): Promise<Mp4Info | null> {
  try {
    const response = await fetch(url, { headers: { Range: "bytes=0-65535" }, signal: AbortSignal.timeout(5000) });
    const size = Number(response.headers.get("content-range")?.split("/")[1]);
    if (response.status !== 206 || !size) {
      await response.body?.cancel();
      return null;
    }
    const start = await response.arrayBuffer();
    return { url, size, codec: findCodec(start), ...(readDimensions(start) ?? { width: 0, height: 0 }) };
  } catch {
    return null;
  }
}

/** Finds the first track with a picture. Each track has a `tkhd` box, which ends with its width and height. */
export function readDimensions(start: ArrayBuffer): { width: number; height: number } | null {
  const bytes = new Uint8Array(start);
  const view = new DataView(start);
  for (let i = 4; i + 100 <= bytes.length; i++) {
    if (bytes[i] !== 0x74 || bytes[i + 1] !== 0x6b || bytes[i + 2] !== 0x68 || bytes[i + 3] !== 0x64) continue;
    // Newer versions of the box store some times in twice the space.
    const end = i + (bytes[i + 4] === 1 ? 100 : 88);
    if (end > bytes.length) return null;
    const width = view.getUint16(end - 8);
    const height = view.getUint16(end - 4);
    if (width && height) return { width, height };
  }
  return null;
}

/** Each track has an `stsd` box, which starts with the name of its codec after some other fields. */
export function findCodec(start: ArrayBuffer): Codec | undefined {
  const text = new TextDecoder("latin1").decode(start);
  for (let i = text.indexOf("stsd"); i !== -1; i = text.indexOf("stsd", i + 4)) {
    const codec = readCodec(text.slice(i + 16, i + 20));
    if (codec) return codec;
  }
}
