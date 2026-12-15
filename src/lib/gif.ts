import { applyPalette, GIFEncoder, quantize } from "gifenc";
import { BlobSource, CanvasSink, Input, MP4 } from "mediabunny";

/** GIFs grow quickly with size, and few places show them larger than this. */
const MAX_SIDE = 640;

/** Converts a silent MP4 to a looping GIF. */
export async function makeGif(
  file: Blob,
  signal: AbortSignal,
  onProgress: (progress: number) => void,
): Promise<Blob> {
  using input = new Input({ source: new BlobSource(file), formats: [MP4] });
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) {
    throw new Error("This browser can’t make GIFs. Save the MP4 instead.");
  }

  const sourceWidth = await track.getDisplayWidth();
  const sourceHeight = await track.getDisplayHeight();
  const scale = Math.min(1, MAX_SIDE / Math.max(sourceWidth, sourceHeight));
  const width = Math.round(sourceWidth * scale);
  const height = Math.round(sourceHeight * scale);

  const start = await track.getFirstTimestamp();
  const duration = (await track.computeDuration()) - start;
  const gif = GIFEncoder();
  let shownUntil = 0;

  for await (const frame of new CanvasSink(track, { width, height, fit: "fill", poolSize: 1 }).canvases()) {
    signal.throwIfAborted();
    // GIF timing is in hundredths of a second, and browsers slow down frames shorter than two.
    const end = Math.round((frame.timestamp + frame.duration - start) * 100);
    if (end - shownUntil < 2) continue;

    const context = frame.canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    const { data } = context.getImageData(0, 0, width, height);
    const palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), width, height, { palette, delay: (end - shownUntil) * 10 });
    shownUntil = end;

    onProgress(Math.min(end / 100 / duration, 1));
    await new Promise((resolve) => setTimeout(resolve)); // Let the page update between frames.
  }

  gif.finish();
  return new Blob([gif.bytes()], { type: "image/gif" });
}
