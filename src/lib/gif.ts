import { applyPalette, GIFEncoder, quantize } from "gifenc";
import { BlobSource, CanvasSink, Input, MP4 } from "mediabunny";
import { readWebp } from "./webp";

/** GIFs grow quickly with size, and few places show them larger than this. */
const MAX_SIDE = 640;

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

interface Animation {
  width: number;
  height: number;
  /** Seconds. */
  duration: number;
  /** Each frame is drawn when asked for, with the time it stays until. */
  frames: AsyncIterable<{ context: Context; end: number }>;
}

/** Converts a silent MP4 or an animated WebP to a looping GIF. */
export async function makeGif(
  file: Blob,
  signal: AbortSignal,
  onProgress: (progress: number) => void,
): Promise<Blob> {
  using input = new Input({ source: new BlobSource(file), formats: [MP4] });
  const isWebp = file.type === "image/webp";
  const { width, height, duration, frames } = isWebp ? await openWebp(file) : await openMp4(input);

  const gif = GIFEncoder();
  let shownUntil = 0;

  for await (const frame of frames) {
    signal.throwIfAborted();
    // GIF timing is in hundredths of a second, and browsers slow down frames shorter than two.
    const end = Math.round(frame.end * 100);
    if (end - shownUntil < 2) continue;

    const { data } = frame.context.getImageData(0, 0, width, height);
    const { indexes, ...colors } = reduceColors(data);
    gif.writeFrame(indexes, width, height, { ...colors, delay: (end - shownUntil) * 10 });
    shownUntil = end;

    onProgress(Math.min(end / 100 / duration, 1));
    await new Promise((resolve) => setTimeout(resolve)); // Let the page update between frames.
  }

  gif.finish();
  return new Blob([gif.bytes()], { type: "image/gif" });
}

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
  return { ...size, duration: (await track.computeDuration()) - start, frames: frames() };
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
  return { ...size, duration, frames: frames() };
}

function fit(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function createContext(width: number, height: number): CanvasRenderingContext2D {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  return canvas.getContext("2d", { willReadFrequently: true })!;
}

/** GIF frames have up to 256 colors. One is set aside for see-through pixels if there are any. */
function reduceColors(pixels: Uint8ClampedArray) {
  const isClear = (index: number) => pixels[index * 4 + 3]! < 128;
  let transparent = false;
  for (let i = 0; i < pixels.length / 4 && !transparent; i++) transparent = isClear(i);

  const palette = quantize(pixels, transparent ? 255 : 256);
  const indexes = applyPalette(pixels, palette);
  if (!transparent) return { indexes, palette };

  const transparentIndex = palette.push([0, 0, 0]) - 1;
  for (let i = 0; i < indexes.length; i++) if (isClear(i)) indexes[i] = transparentIndex;
  return { indexes, palette, transparent, transparentIndex };
}
