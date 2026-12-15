import type { PostUrl } from "../../shared/post-url.js";
import type { ImageExt, MediaItem, MediaOption, Post } from "../../shared/types.js";
import { PostError } from "../errors.js";
import { tidyText } from "../text.js";

/** Threads only puts post data in the page for search engines. */
const USER_AGENT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

interface ImageFile {
  url: string;
  width?: number;
  height?: number;
}

/** The parts we use of the post data embedded in a Threads page. */
interface ThreadsPost {
  code?: string;
  user?: { username?: string } | null;
  caption?: { text?: string } | null;
  original_width?: number | null;
  original_height?: number | null;
  image_versions2?: { candidates?: ImageFile[] } | null;
  video_versions?: { url: string }[] | null;
  video_dash_manifest?: string | null;
  carousel_media?: ThreadsPost[] | null;
  giphy_media_info?: {
    images?: { fixed_height?: { url?: string; width?: number; height?: number } | null } | null;
  } | null;
  text_post_app_info?: { share_info?: { quoted_post?: ThreadsPost | null } | null } | null;
}

export async function threads({ url }: PostUrl): Promise<Post> {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(9000),
  });
  if (response.status === 404) throw new PostError("This Threads post doesn’t exist.", 404);
  if (!response.ok) throw new Error(`Threads returned ${response.status}`);

  // Share links redirect to the post. Posts hidden from signed-out visitors redirect to the home page.
  const code = new URL(response.url).pathname.match(/\/(?:post|t)\/([\w-]+)/)?.[1];
  const post = code && findPost(await response.text(), code);
  if (!post) {
    throw new PostError("Threads won’t show this post. It may be deleted, private or only visible when signed in.", 404);
  }
  return toPost(code, post);
}

/** The page also holds replies and suggested posts, so match on the post's own code. */
export function findPost(html: string, code: string): ThreadsPost | null {
  let withoutMedia: ThreadsPost | null = null;
  for (const [, json] of html.matchAll(/<script\b[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)) {
    if (!json?.includes(code)) continue;
    let data: unknown;
    try {
      data = JSON.parse(json);
    } catch {
      continue;
    }
    for (const post of postsIn(data)) {
      if (post.code !== code) continue;
      if (toPost(code, post).items.length > 0) return post;
      withoutMedia ??= post;
    }
  }
  return withoutMedia;
}

function* postsIn(value: unknown): Generator<ThreadsPost> {
  if (typeof value !== "object" || value === null) return;
  if ("code" in value) yield value as ThreadsPost;
  for (const child of Object.values(value)) yield* postsIn(child);
}

export function toPost(code: string, post: ThreadsPost): Post {
  const ownItems = toItems(post);
  const quoted = post.text_post_app_info?.share_info?.quoted_post;
  const quotedItems = ownItems.length === 0 && quoted ? toItems(quoted) : [];
  // A post that only quotes someone's media is usually shared for that media.
  const source = quotedItems.length > 0 ? quoted! : post;
  return {
    platform: "threads",
    id: code,
    author: source.user?.username ?? "threads",
    text: tidyText(source.caption?.text ?? ""),
    items: source === post ? ownItems : quotedItems,
  };
}

function toItems(post: ThreadsPost): MediaItem[] {
  const parts = post.carousel_media?.length ? post.carousel_media : [post];
  return parts.flatMap((part) => toVideo(part) ?? toGif(part) ?? toImage(part) ?? []);
}

function toVideo(post: ThreadsPost): MediaItem | null {
  // Threads lists the same file several times.
  const url = post.video_versions?.[0]?.url;
  if (!url) return null;

  const width = post.original_width || 16;
  const height = post.original_height || 9;
  const { videos, audio } = parseManifest(post.video_dash_manifest ?? "");
  const isMain = (track: Track) => Math.abs((track.width * track.height) / (width * height) - 1) < 0.05;

  const options: MediaOption[] = videos
    .sort((a, b) => b.width * b.height - a.width * a.height)
    .filter((track) => !isMain(track))
    .map((track) => ({
      label: `${Math.min(track.width, track.height)}p`,
      ext: "mp4",
      size: track.size && track.size + (audio?.size ?? 0),
      delivery: { type: "merge", video: track.url, audio: audio?.url },
    }));

  const shortSide = Math.min(width, height);
  const main: MediaOption = {
    label: post.original_width ? `${shortSide}p` : "MP4",
    ext: "mp4",
    delivery: { type: "direct", url },
  };
  const position = options.findIndex((option) => parseInt(option.label) < shortSide);
  options.splice(position === -1 ? options.length : position, 0, main);

  return { kind: "video", width, height, poster: post.image_versions2?.candidates?.[0]?.url, preview: url, options };
}

/** GIFs on Threads are GIPHY files. The post links a small copy; the original sits next to it. */
function toGif(post: ThreadsPost): MediaItem | null {
  const image = post.giphy_media_info?.images?.fixed_height;
  if (!image?.url) return null;
  const original = image.url.replace(/\/[^/]+$/, "");
  return {
    kind: "gif",
    width: image.width || 1,
    height: image.height || 1,
    preview: `${original}/giphy.mp4`,
    options: [
      { label: "GIF", ext: "gif", delivery: { type: "direct", url: `${original}/giphy.gif` } },
      { label: "MP4", ext: "mp4", delivery: { type: "direct", url: `${original}/giphy.mp4` } },
    ],
  };
}

function toImage(post: ThreadsPost): MediaItem | null {
  // Ordered from the original down to small copies, followed by square crops.
  const files = post.image_versions2?.candidates ?? [];
  const original = files[0];
  if (!original) return null;

  const width = original.width || post.original_width || 1;
  const height = original.height || post.original_height || 1;
  const isWholeImage = (file: ImageFile) =>
    file.width && file.height && Math.abs(file.width / file.height / (width / height) - 1) < 0.02;
  const preview = files.findLast((file) => isWholeImage(file) && file.width! >= 720) ?? original;
  const ext = imageExt(original.url);

  return {
    kind: "image",
    width,
    height,
    preview: preview.url,
    options: [{ label: ext.toUpperCase(), ext, delivery: { type: "direct", url: original.url } }],
  };
}

/** Links can ask for a conversion, e.g. `stp=dst-jpg_e35`, which matters more than the file name. */
function imageExt(url: string): ImageExt {
  const ext = url.match(/[?&]stp=[^&]*dst-(jpe?g|png|webp)/)?.[1] ?? url.match(/\.(jpe?g|png|webp)(?:\?|$)/)?.[1];
  return ext === "png" || ext === "webp" ? ext : "jpg";
}

interface Track {
  url: string;
  width: number;
  height: number;
  size?: number;
}

/** Reads the tracks from a DASH manifest, where video and audio are separate files. */
export function parseManifest(xml: string): { videos: Track[]; audio?: Track } {
  const videos: Track[] = [];
  let audio: Track | undefined;
  for (const [, attributes = "", body = ""] of xml.matchAll(/<Representation\b([^>]*)>([\s\S]*?)<\/Representation>/g)) {
    const read = (name: string) => attributes.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
    const url = body.match(/<BaseURL>([^<]+)<\/BaseURL>/)?.[1]?.replace(/&amp;/g, "&");
    if (!url) continue;
    const track: Track = {
      url,
      width: Number(read("width") ?? 0),
      height: Number(read("height") ?? 0),
      size: Number(read("FBContentLength")) || undefined,
    };
    if (read("mimeType")?.startsWith("audio/")) audio ??= track;
    else if (track.width && track.height) videos.push(track);
  }
  return { videos, audio };
}
