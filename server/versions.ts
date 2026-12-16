/** H.264 plays everywhere. The others don't, but sites often use them for their largest sizes. */
export type Codec = "H.264" | "HEVC" | "AV1" | "VP9";

/** One quality of a video. */
export interface Version {
  width: number;
  height: number;
  codec: Codec;
}

/**
 * Picks one version of each size, largest first. Codecs other than H.264 are only for sizes it doesn't reach.
 * When several have the same size, the first one wins.
 */
export function pickVersions<T extends Version>(all: T[]): T[] {
  const largest = Math.max(0, ...all.filter(isH264).map(shortSide));
  const versions = new Map<number, T>();
  for (const version of [...all.filter(isH264), ...all.filter((version) => !isH264(version))]) {
    const side = shortSide(version);
    // Sizes can be a few pixels apart, like 540 and 576. That's not worth another codec.
    if (versions.has(side) || (!isH264(version) && side < largest * 1.1)) continue;
    versions.set(side, version);
  }
  return [...versions.values()].sort((a, b) => shortSide(b) - shortSide(a));
}

/** For example `720p`, or `1080p HEVC`. */
export function versionLabel(version: Version): string {
  const size = shortSide(version) ? `${shortSide(version)}p` : "MP4";
  return isH264(version) ? size : `${size} ${version.codec}`;
}

/** Codecs are written like `avc1.64001f`, or just `avc1`. */
export function readCodec(text: string): Codec | null {
  if (/^avc[13]/.test(text)) return "H.264";
  if (/^(hvc1|hev1)/.test(text)) return "HEVC";
  if (text.startsWith("av01")) return "AV1";
  if (text.startsWith("vp09")) return "VP9";
  return null;
}

export function isH264({ codec }: Version): boolean {
  return codec === "H.264";
}

export function shortSide({ width, height }: { width: number; height: number }): number {
  return Math.min(width, height);
}
