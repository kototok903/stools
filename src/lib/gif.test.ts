import { expect, test } from "bun:test";
import { type Animation, encodeGif } from "./gif";

const SIZE = 32;
const CLEAR = [0, 0, 0, 0];
const RED = [255, 0, 0, 255];
const BLUE = [0, 0, 255, 255];

type Picture = (x: number, y: number) => number[];

/** Enough detail to take up space, in few enough colors to be kept exactly. */
const detailed: Picture = (x, y) => [((x * 7 + y * 13) % 5) * 60, ((x * y) % 7) * 40, 0, 255];

const withSquare = (below: Picture, left: number, color: number[]): Picture => (x, y) =>
  x >= left && x < left + 8 && y < 8 ? color : below(x, y);

const draw = (picture: Picture) =>
  new Uint8ClampedArray(Array.from({ length: SIZE * SIZE }, (_, i) => picture(i % SIZE, Math.floor(i / SIZE))).flat());

async function encode(pictures: Picture[], onProgress = (_: number) => {}): Promise<Uint8Array> {
  async function* frames() {
    for (const [i, picture] of pictures.entries()) {
      const data = draw(picture);
      yield { context: { getImageData: () => ({ data }) as unknown as ImageData }, end: (i + 1) / 10 };
    }
  }
  const animation: Animation = {
    width: SIZE,
    height: SIZE,
    duration: pictures.length / 10,
    frameCount: pictures.length,
    frames,
  };
  const gif = await encodeGif(animation, new AbortController().signal, onProgress);
  return new Uint8Array(await gif.arrayBuffer());
}

test("doesn't store pixels again when they stay the same", async () => {
  const one = await encode([detailed]);
  const ten = await encode(Array.from({ length: 10 }, () => detailed));
  expect(ten.length).toBeLessThan(one.length * 2);
});

test("shows every frame as it was", async () => {
  const pictures = [detailed, withSquare(detailed, 0, RED), withSquare(detailed, 16, BLUE), detailed];
  const shown = play(await encode(pictures));
  expect(shown).toHaveLength(pictures.length);
  pictures.forEach((picture, i) => expect(shown[i]).toEqual([...draw(picture)]));
});

test("clears what's left of the previous frame in see-through animations", async () => {
  const pictures = [withSquare(() => CLEAR, 0, RED), withSquare(() => CLEAR, 16, BLUE), () => CLEAR];
  const shown = play(await encode(pictures));
  pictures.forEach((picture, i) => expect(shown[i]).toEqual([...draw(picture)]));
});

test("handles animations with nothing to see", async () => {
  expect(play(await encode([() => CLEAR]))).toEqual([[...draw(() => CLEAR)]]);
});

test("only ever moves progress forward, up to the end", async () => {
  const steps: number[] = [];
  await encode([detailed, detailed, detailed], (progress) => steps.push(progress));
  expect(steps).toEqual(steps.toSorted((a, b) => a - b));
  expect(steps.at(-1)).toBe(1);
});

/** Plays a GIF the way a browser does, and returns the screen's pixels after each frame. */
function play(gif: Uint8Array): number[][] {
  const colorsAt = (at: number, flags: number) => gif.subarray(at, at + 3 * 2 ** ((flags & 7) + 1));
  const shared = colorsAt(13, gif[10]!);
  const screen = new Array<number>(SIZE * SIZE * 4).fill(0);
  const shown: number[][] = [];
  let at = 13 + shared.length;
  let control = [0, 0, 0, 0];

  while (gif[at] !== 0x3b) {
    const isPicture = gif[at] === 0x2c;
    if (!isPicture && gif[at + 1] === 0xf9) control = [...gif.subarray(at + 3, at + 7)];
    let colors = shared;
    if (isPicture) {
      const flags = gif[at + 9]!;
      at += 10;
      if (flags & 0x80) {
        colors = colorsAt(at, flags);
        at += colors.length;
      }
      at += 1;
    } else {
      at += 2;
    }
    const data: number[] = [];
    for (; gif[at]; at += gif[at]! + 1) data.push(...gif.subarray(at + 1, at + 1 + gif[at]!));
    at += 1;
    if (!isPicture) continue;

    const flags = control[0]!;
    unpack(data).forEach((color, i) => {
      if (flags & 1 && color === control[3]) return;
      screen.splice(i * 4, 4, ...colors.subarray(color * 3, color * 3 + 3), 255);
    });
    shown.push([...screen]);
    if (((flags >> 2) & 7) === 2) screen.fill(0);
  }
  return shown;
}

/** Undoes a GIF's compression, for pictures with 256 colors. */
function unpack(data: number[]): number[] {
  const pixels: number[] = [];
  let table: number[][] = [];
  let previous: number[] | null = null;
  let width = 9;
  for (let bit = 0; ; ) {
    let code = 0;
    for (let i = 0; i < width; i++, bit++) code |= ((data[bit >> 3]! >> (bit & 7)) & 1) << i;
    if (code === 257) return pixels;
    if (code === 256) {
      table = Array.from({ length: 258 }, (_, i) => [i]);
      previous = null;
      width = 9;
      continue;
    }
    const run: number[] = table[code] ?? [...previous!, previous![0]!];
    if (previous && table.length < 4096) table.push([...previous, run[0]!]);
    if (table.length === 2 ** width && width < 12) width++;
    pixels.push(...run);
    previous = run;
  }
}
