export type Platform = "x" | "threads" | "instagram" | "facebook" | "tiktok" | "bluesky" | "pinterest" | "youtube" | "youtube-comment";

/** How the browser turns an option into a file. */
export type Delivery =
  | AudioSource
  /** Get a file, then keep only its sound. */
  | { type: "audio"; source: AudioSource }
  /** Download separate video and audio tracks, then join them into one MP4. */
  | { type: "merge"; video: string; audio?: string }
  /** Download an MP4 or animated WebP, then convert it to a GIF. */
  | { type: "gif"; url: string }
  /** Open the file in a new tab, to save it from there. For sites that don't let us download it. */
  | { type: "open"; url: string };

/** Ways to get a file that can have sound in it. */
export type AudioSource =
  /** Download the file as it is. */
  | { type: "direct"; url: string }
  /** Download a video that's split into many short files, then join them into one MP4. */
  | { type: "stream"; url: string }
  /** Ask the server to make the file, then download it from there. The answer is a list of `PrepareEvent`s. */
  | { type: "server"; url: string };

export type ImageExt = "jpg" | "png" | "webp";

export interface MediaOption {
  label: string;
  ext: "mp4" | "m4a" | "gif" | ImageExt;
  /** Bytes. Left out when the source doesn't say. */
  size?: number;
  /** Quality of the sound, for options that are only sound. Left out when unknown. */
  kbps?: number;
  delivery: Delivery;
}

export interface AudioTags {
  title?: string;
  artist?: string;
  album?: string;
  year?: number;
}

export interface MediaItem {
  kind: "video" | "gif" | "image" | "audio";
  width: number;
  height: number;
  poster?: string;
  /** An MP4 or a sound file the browser can play directly, or a screen-sized copy of an image. */
  preview: string;
  /** The preview is a web page with a player, not a file. */
  isEmbed?: boolean;
  /** Details for the sound file. The post's text and author are used for what's left out. */
  tags?: AudioTags;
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

/** What this server can do besides looking up posts. Providers return the best result these allow. */
export interface Capabilities {
  /** Files may pass through the server, for sites that don't let the browser read them. */
  proxy: boolean;
  /** The server can run yt-dlp and keep files between requests. */
  ytDlp: boolean;
}

export interface ApiError {
  error: string;
}
