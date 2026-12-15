import type { MediaItem, MediaOption, Post } from "../../shared/types";

export function formatSize(bytes: number): string {
  return bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;
}

/** For example `nasa-1863174392466-2-720p.mp4`. The position is only there for posts with several files. */
export function fileName(post: Post, item: MediaItem, option: MediaOption): string {
  const position = post.items.length > 1 ? post.items.indexOf(item) + 1 : null;
  const quality = option.label.toLowerCase() === option.ext ? null : option.label;
  return `${[post.author, post.id, position, quality].filter(Boolean).join("-")}.${option.ext}`;
}
