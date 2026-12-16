import type { Platform } from "./types.js";

/**
 * What a platform can need from the server, besides looking up posts:
 * - `proxy`: files pass through the server, because the browser can't get them from the site itself.
 * - `yt-dlp`: the server runs yt-dlp and keeps the finished files for a while.
 */
export type Need = "proxy" | "yt-dlp";

interface PlatformInfo {
  name: string;
  /** The platform is off on servers that don't offer all of these. */
  needs?: Need[];
}

export const PLATFORMS: Record<Platform, PlatformInfo> = {
  x: { name: "X" },
  bluesky: { name: "Bluesky" },
  threads: { name: "Threads" },
  instagram: { name: "Instagram" },
  pinterest: { name: "Pinterest", needs: ["proxy"] },
  youtube: { name: "YouTube", needs: ["proxy", "yt-dlp"] },
  "youtube-comment": { name: "YouTube comment", needs: ["proxy"] },
};
