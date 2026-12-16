export type Platform = "x" | "threads" | "instagram" | "facebook" | "tiktok" | "bluesky" | "pinterest" | "youtube" | "youtube-comment";

/** How the browser turns an option into a file. */
export type Delivery =
  /** Download the file as it is. */
  | { type: "direct"; url: string }
  /** Download separate video and audio tracks, then join them into one MP4. */
  | { type: "merge"; video: string; audio?: string }
  /** Download a video that's split into many short files, then join them into one MP4. */
  | { type: "stream"; url: string }
  /** Download an MP4 or animated WebP, then convert it to a GIF. */
  | { type: "gif"; url: string }
  /** Open the file in a new tab, to save it from there. For sites that don't let us download it. */
  | { type: "open"; url: string }
  /** Ask the server to make the file, then download it from there. The answer is a list of `PrepareEvent`s. */
  | { type: "server"; url: string };

export type ImageExt = "jpg" | "png" | "webp";

export interface MediaOption {
  label: string;
  ext: "mp4" | "gif" | ImageExt;
  /** Bytes. Left out when the source doesn't say. */
  size?: number;
  delivery: Delivery;
}

export interface MediaItem {
  kind: "video" | "gif" | "image";
  width: number;
  height: number;
  poster?: string;
  /** An MP4 the browser can play directly, or a screen-sized copy of an image. */
  preview: string;
  /** The preview is a web page with a player, not a file. */
  isEmbed?: boolean;
  /** Best quality first. Empty when the preview is all we can offer. */
  options: MediaOption[];
}

export interface Post {
  platform: Platform;
  id: string;
  author: string;
  /** The post's own words, with line breaks. */
  text: string;
  /** Empty for posts without media. */
  items: MediaItem[];
}

/** Sent one per line while the server makes a file. */
export type PrepareEvent =
  | { type: "progress"; loaded: number; total: number }
  | { type: "joining" }
  | { type: "file"; url: string }
  | { type: "error"; error: string };

export interface ApiError {
  error: string;
}
