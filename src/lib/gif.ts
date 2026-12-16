import { applyPalette, GIFEncoder, quantize } from "gifenc";
import { BlobSource, CanvasSink, Input, MP4 } from "mediabunny";
import { readWebp } from "./webp";

/** GIFs grow quickly with size, and few places show them larger than this. */
const MAX_SIDE = 640;

/** How many pixels to pick the colors from. More of them take longer, but don't look any better. */
const MAX_SAMPLES = 2_000_000;

/** What happens to a GIF's frame before the next one is drawn. */
const KEEP = 1;
const CLEAR = 2;

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface Animation {
  width: number;
  height: number;
  /** Seconds. */
  duration: number;
  frameCount: number;
  /** Plays from the start on each call. Each frame is drawn when asked for, with the time it stays until. */
  frames: () => AsyncIterable<{ context: Pick<Context, "getImageData">; end: number }>;
}

/** Converts a silent MP4 or an animated WebP to a looping GIF. */
export async function makeGif(
  file: Blob,
  signal: AbortSignal,
  onProgress: (progress: number) => void,
): Promise<Blob> {
  using input = new Input({ source: new BlobSource(file), formats: [MP4] });
  const isWebp = file.type === "image/webp";
  return await encodeGif(isWebp ? await openWebp(file) : await openMp4(input), signal, onProgress);
}

/**
 * Goes through the animation twice: to pick colors that suit all of it, then to write the frames.
 * With the same colors throughout, still areas are exactly the same in every frame and can be left out.
 */
export async function encodeGif(
  animation: Animation,
  signal: AbortSignal,
  onProgress: (progress: number) => void,
): Promise<Blob> {
  const { width, height } = animation;
  const { palette, hasClear } = await pickColors(readFrames(animation, signal, (done) => onProgress(done / 2)), animation);
  const transparentIndex = palette.push([0, 0, 0]) - 1;

  const gif = GIFEncoder();
  let shown: Uint8Array | null = null;
  let shownUntil = 0;

  for await (const { pixels, end: seconds } of readFrames(animation, signal, (done) => onProgress((1 + done) / 2))) {
    // GIF timing is in hundredths of a second, and browsers slow down frames shorter than two.
    const end = Math.round(seconds * 100);
    if (end - shownUntil < 2) continue;

    const indexes = applyPalette(pixels, palette.slice(0, transparentIndex));
    const written = indexes.slice();
    for (let i = 0; i < written.length; i++) {
      if (hasClear ? isClear(pixels, i) : indexes[i] === shown?.[i]) written[i] = transparentIndex;
    }

    gif.writeFrame(written, width, height, {
      palette: shown ? undefined : palette, // The first frame's colors are used for the rest too.
      delay: (end - shownUntil) * 10,
      transparent: true,
      transparentIndex,
      // Transparent pixels show the previous frame, unless it's cleared for them to be see-through.
      dispose: hasClear ? CLEAR : KEEP,
    });
    shown = indexes;
    shownUntil = end;
  }

  gif.finish();
  return new Blob([gif.bytes()], { type: "image/gif" });
}

async function* readFrames(
  { width, height, duration, frames }: Animation,
  signal: AbortSignal,
  onProgress: (progress: number) => void,
) {
  for await (const { context, end } of frames()) {
    signal.throwIfAborted();
    yield { pixels: context.getImageData(0, 0, width, height).data, end };
    onProgress(Math.min(end / duration, 1));
    await new Promise((resolve) => setTimeout(resolve)); // Let the page update between frames.
  }
}

/** GIFs have up to 256 colors. One is set aside for transparent pixels. */
async function pickColors(frames: ReturnType<typeof readFrames>, { width, height, frameCount }: Animation) {
  const step = Math.ceil((width * height * frameCount) / MAX_SAMPLES);
  const samples = new Uint32Array(Math.ceil((width * height) / step) * frameCount);
  let count = 0;
  let start = 0;
  let hasClear = false;

  for await (const { pixels } of frames) {
    const colors = new Uint32Array(pixels.buffer);
    for (let i = 0; i < colors.length && !hasClear; i++) hasClear = isClear(pixels, i);
    for (let i = start; i < colors.length; i += step) {
      if (!isClear(pixels, i)) samples[count++] = colors[i]!;
    }
    start = (start + 1) % step; // Frames are often alike, so each one gives different pixels.
  }
  const palette = count ? quantize(new Uint8Array(samples.slice(0, count).buffer), 255) : [];
  return { palette, hasClear };
}

const isClear = (pixels: Uint8ClampedArray, index: number) => pixels[index * 4 + 3]! < 128;

async function openMp4(input: Input): Promise<Animation> {
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) {
    throw new Error("This browser can’t make GIFs. Save the MP4 instead.");
  }
  const size = fit(await track.getDisplayWidth(), await track.getDisplayHeight());
  const start = await track.getFirstTimestamp();

  async function* frames() {
    for await (const frame of new CanvasSink(track!, { ...size, fit: "fill", poolSize: 1 }).canvases()) {
      const context = frame.canvas.getContext("2d") as Context;
      yield { context, end: frame.timestamp + frame.duration - start };
    }
  }
  const duration = (await track.computeDuration()) - start;
  const { packetCount } = await track.computePacketStats();
  return { ...size, duration, frameCount: packetCount, frames };
}

async function openWebp(file: Blob): Promise<Animation> {
  const image = readWebp(new Uint8Array(await file.arrayBuffer()));
  if (image.frames.length === 0) throw new Error("This picture doesn’t move. Save the WEBP instead.");
  const size = fit(image.width, image.height);

  async function* frames() {
    // Frames build on each other, so they're put together at full size first.
    const whole = createContext(image.width, image.height);
    const scaled = createContext(size.width, size.height);
    let end = 0;
    for (const { file, x, y, width, height, duration, overwrites, isCleared } of image.frames) {
      const picture = await createImageBitmap(file);
      if (overwrites) whole.clearRect(x, y, width, height);
      whole.drawImage(picture, x, y);
      picture.close();

      scaled.clearRect(0, 0, size.width, size.height);
      scaled.drawImage(whole.canvas, 0, 0, size.width, size.height);
      end += duration / 1000;
      yield { context: scaled, end };
      if (isCleared) whole.clearRect(x, y, width, height);
    }
  }
  const duration = image.frames.reduce((sum, frame) => sum + frame.duration, 0) / 1000;
  return { ...size, duration, frameCount: image.frames.length, frames };
}

function fit(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function createContext(width: number, height: number): CanvasRenderingContext2D {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  return canvas.getContext("2d", { willReadFrequently: true })!;
}
