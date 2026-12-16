import type { AudioTags, MediaItem, MediaOption, Post } from "../../shared/types";

export function formatSize(bytes: number): string {
  return bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;
}

/**
 * Threads and Instagram sometimes send a different image format than the link says, and some sounds on TikTok are MP3
 * files. So trust the file itself.
 */
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "audio/mpeg": "mp3",
};

/** For example `nasa-1863174392466-2-720p.mp4`. The position is only there for posts with several files. */
export function fileName(post: Post, item: MediaItem, option: MediaOption, fileType = ""): string {
  const position = post.items.length > 1 ? post.items.indexOf(item) + 1 : null;
  const isOnlyOne = option.label.toLowerCase() === option.ext || option.delivery.type === "audio";
  const quality = isOnlyOne ? null : option.label.replaceAll(" ", "-");
  return `${[post.author, post.id, position, quality].filter(Boolean).join("-")}.${EXTENSIONS[fileType] ?? option.ext}`;
}

/** What to write in a sound file, so it's recognizable in a music player. */
export function describeAudio(post: Post, { tags }: MediaItem, link?: string): AudioTags & { comment?: string } {
  const line = post.text.split("\n")[0]!.trim();
  const title = line.length > 120 ? `${line.slice(0, 119).trimEnd()}…` : line;
  return { ...tags, title: tags?.title ?? (title || undefined), artist: tags?.artist ?? post.author, comment: link };
}
