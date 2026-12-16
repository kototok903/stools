/** gifenc ships without types. These cover what we use. */
declare module "gifenc" {
  type Palette = number[][];
  export function quantize(pixels: Uint8Array | Uint8ClampedArray, maxColors: number): Palette;
  export function applyPalette(pixels: Uint8Array | Uint8ClampedArray, palette: Palette): Uint8Array;
  export function GIFEncoder(): {
    writeFrame(
      indexes: Uint8Array,
      width: number,
      height: number,
      options: {
        /** Frames without one use the first frame's. */
        palette?: Palette;
        /** Milliseconds. */
        delay: number;
        transparent?: boolean;
        /** Which color of the palette is see-through. */
        transparentIndex?: number;
        /** What happens to the frame before the next one is drawn. */
        dispose?: number;
      },
    ): void;
    finish(): void;
    bytes(): Uint8Array<ArrayBuffer>;
  };
}
