/** One picture of an animated WebP. It can cover just the part of the image that changed. */
interface WebpFrame {
  /** A WebP file with only this picture, which every browser can decode. */
  file: Blob;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Milliseconds. */
  duration: number;
  /** Replaces what's below, even where it's transparent. */
  overwrites: boolean;
  /** Its area is cleared before the next frame. */
  isCleared: boolean;
}

/** Splits an animated WebP into pictures, because Safari can't decode the animation for us. */
export function readWebp(bytes: Uint8Array<ArrayBuffer>): { width: number; height: number; frames: WebpFrame[] } {
  let width = 0;
  let height = 0;
  const frames: WebpFrame[] = [];

  for (const { name, data } of chunksOf(bytes.subarray(12))) {
    if (name === "VP8X") {
      width = read24(data, 4) + 1;
      height = read24(data, 7) + 1;
    }
    if (name !== "ANMF") continue;
    const flags = data[15]!;
    frames.push({
      file: toFile(data.subarray(6, 12), data.subarray(16)),
      x: read24(data, 0) * 2,
      y: read24(data, 3) * 2,
      width: read24(data, 6) + 1,
      height: read24(data, 9) + 1,
      duration: read24(data, 12),
      overwrites: (flags & 2) !== 0,
      isCleared: (flags & 1) !== 0,
    });
  }
  return { width, height, frames };
}

function* chunksOf(bytes: Uint8Array<ArrayBuffer>) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let start = 0; start + 8 <= bytes.length; ) {
    const size = view.getUint32(start + 4, true);
    const name = String.fromCharCode(...bytes.subarray(start, start + 4));
    yield { name, data: bytes.subarray(start + 8, start + 8 + size) };
    start += 8 + size + (size % 2); // Chunks always take up an even number of bytes.
  }
}

/** `size` is the frame's width and height as WebP writes them. */
function toFile(size: Uint8Array, picture: Uint8Array<ArrayBuffer>): Blob {
  // Pictures with separate transparency need a header that says so.
  const hasAlpha = String.fromCharCode(...picture.subarray(0, 4)) === "ALPH";
  const header = hasAlpha ? [...ascii("VP8X"), 10, 0, 0, 0, 0x10, 0, 0, 0, ...size] : [];
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, 4 + header.length + picture.length, true);
  const start = new Uint8Array([...ascii("RIFF"), ...length, ...ascii("WEBP"), ...header]);
  return new Blob([start, picture], { type: "image/webp" });
}

const ascii = (text: string) => [...text].map((letter) => letter.charCodeAt(0));
const read24 = (bytes: Uint8Array, at: number) => bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16);
