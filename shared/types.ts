export type Platform = "x" | "threads" | "youtube";

/** How the browser turns an option into a file. */
export type Delivery =
  /** Download the file as it is. */
  | { type: "direct"; url: string }
  /** Download separate video and audio tracks, then join them into one MP4. */
  | { type: "merge"; video: string; audio?: string }
  /** Download an MP4, then convert it to a GIF. */
  | { type: "gif"; url: string };

export interface MediaOption {
  label: string;
  ext: "mp4" | "gif";
  /** Bytes. Left out when the source doesn't say. */
  size?: number;
  delivery: Delivery;
}

export interface MediaItem {
  kind: "video" | "gif";
  width: number;
  height: number;
  poster?: string;
  /** An MP4 the browser can play directly. */
  preview: string;
  /** Best quality first. */
  options: MediaOption[];
}

export interface Post {
  platform: Platform;
  id: string;
  author: string;
  title: string;
  items: MediaItem[];
}

export interface ApiError {
  error: string;
}
