import type { MediaItem, MediaOption, Post } from "../../shared/types";

export function formatSize(bytes: number): string {
  return bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;
}

/** Threads and Instagram sometimes send a different image format than the link says, so trust the file itself. */
const IMAGE_EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** For example `nasa-1863174392466-2-720p.mp4`. The position is only there for posts with several files. */
export function fileName(post: Post, item: MediaItem, option: MediaOption, fileType = ""): string {
  const position = post.items.length > 1 ? post.items.indexOf(item) + 1 : null;
  const quality = option.label.toLowerCase() === option.ext ? null : option.label.replaceAll(" ", "-");
  return `${[post.author, post.id, position, quality].filter(Boolean).join("-")}.${IMAGE_EXTENSIONS[fileType] ?? option.ext}`;
}
