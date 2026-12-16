import type { PostUrl } from "../../shared/post-url.js";
import type { MediaItem, Post } from "../../shared/types.js";
import { PostError } from "../errors.js";
import { tidyText } from "../text.js";
import { BROWSER } from "../user-agent.js";

/** The parts we use of the post data embedded in a page. */
export interface TikTokPost {
  desc?: string;
  /** The same text as `desc`, but split into lines. */
  contents?: { desc?: string }[] | null;
  author?: { uniqueId?: string } | null;
  video?: { cover?: string; bitrateInfo?: VideoFile[] | null } | null;
  /** Photo posts have this, and a `video` without files. */
  imagePost?: {
    title?: string;
    images?: { imageURL?: { urlList?: string[] }; imageWidth?: number; imageHeight?: number }[];
  } | null;
}

interface VideoFile {
  /** Such as `h264` or `h265_hvc1`. */
  CodecType?: string;
  Bitrate?: number;
  PlayAddr?: { UrlList?: string[]; Width?: number; Height?: number; DataSize?: string | number };
}

/** One quality of a video. */
interface Version {
  url: string;
  width: number;
  height: number;
  size?: number;
  isHevc: boolean;
}

interface PageData {
  __DEFAULT_SCOPE__?: {
    "webapp.video-detail"?: { statusCode?: number; itemInfo?: { itemStruct?: TikTokPost } };
  };
}

export async function tiktok({ id, url }: PostUrl): Promise<Post> {
  const postId = id ?? (await followShortLink(url));
  const post = await fetchPost(postId);
  const versions = await Promise.all(toVersions(post.video?.bitrateInfo ?? []).map(withFileLink));
  const items = versions.length > 0 ? [toVideo(versions, post.video?.cover)] : toImages(post);
  // Every post has media, so TikTok must be holding it back.
  if (items.length === 0) throw new PostError("TikTok won’t give out this post’s files. It may only be visible when signed in.", 404);
  return { platform: "tiktok", id: postId, author: post.author?.uniqueId || "tiktok", text: toText(post), items };
}

async function followShortLink(url: string): Promise<string> {
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(5000) });
  const id = response.headers.get("location")?.match(/\/(?:video|photo)\/(\d+)/)?.[1];
  // Links that are no longer valid lead to the home page.
  if (!id) throw new PostError("This link doesn’t lead to a TikTok post. It may have expired.", 404);
  return id;
}

async function fetchPost(id: string): Promise<TikTokPost> {
  // This address works for photos too, and the author's name can be left out.
  const response = await fetch(`https://www.tiktok.com/@/video/${id}`, {
    headers: { "User-Agent": BROWSER },
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error(`TikTok returned ${response.status}`);
  return readPage(await response.text());
}

export function readPage(html: string): TikTokPost {
  const json = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  const details = json && (JSON.parse(json) as PageData).__DEFAULT_SCOPE__?.["webapp.video-detail"];
  if (!details) throw new Error("TikTok sent a page without a post");
  const post = details.itemInfo?.itemStruct;
  if (details.statusCode || !post) {
    throw new PostError("TikTok won’t show this post. It may be deleted, private or only visible when signed in.", 404);
  }
  return post;
}

/**
 * Picks the best file of each size. TikTok often keeps the largest sizes only as HEVC, which plays on fewer devices,
 * so smaller sizes are always H.264.
 */
export function toVersions(files: VideoFile[]): Version[] {
  const all = files
    .toSorted((a, b) => (b.Bitrate ?? 0) - (a.Bitrate ?? 0))
    .flatMap<Version>(({ CodecType = "", PlayAddr }) => {
      // The other links only work with TikTok's cookies.
      const url = PlayAddr?.UrlList?.find((link) => link.includes("/aweme/v1/play/"));
      const isHevc = CodecType.startsWith("h265");
      if (!url || !(isHevc || CodecType === "h264")) return [];
      const { Width: width = 0, Height: height = 0, DataSize } = PlayAddr!;
      return { url, width, height, size: Number(DataSize) || undefined, isHevc };
    });
  const largest = Math.max(0, ...all.filter(({ isHevc }) => !isHevc).map(shortSide));

  const versions = new Map<number, Version>();
  for (const version of all) {
    const side = shortSide(version);
    // Sizes can be a few pixels apart, like 540 and 576. That's not worth another format.
    if (versions.has(side) || (version.isHevc && side < largest * 1.1)) continue;
    versions.set(side, version);
  }
  return [...versions.values()].sort((a, b) => shortSide(b) - shortSide(a));
}

function shortSide({ width, height }: Version): number {
  return Math.min(width, height);
}

/** The links in the page redirect to the file. Its own link also works through our server, which doesn't follow redirects. */
async function withFileLink(version: Version): Promise<Version> {
  const response = await fetch(version.url, { redirect: "manual", signal: AbortSignal.timeout(5000) }).catch(() => null);
  await response?.body?.cancel();
  return { ...version, url: response?.headers.get("location") ?? version.url };
}

export function toVideo(versions: Version[], poster?: string): MediaItem {
  const best = versions[0]!;
  return {
    kind: "video",
    width: best.width || 9,
    height: best.height || 16,
    poster,
    // Not every browser plays HEVC.
    preview: (versions.find(({ isHevc }) => !isHevc) ?? best).url,
    options: versions.map((version) => ({
      label: `${shortSide(version) ? `${shortSide(version)}p` : "MP4"}${version.isHevc ? " HEVC" : ""}`,
      ext: "mp4",
      size: version.size,
      delivery: { type: "direct", url: version.url },
    })),
  };
}

export function toImages({ imagePost }: TikTokPost): MediaItem[] {
  return (imagePost?.images ?? []).flatMap<MediaItem>(({ imageURL, imageWidth, imageHeight }) => {
    const url = imageURL?.urlList?.[0];
    if (!url) return [];
    return {
      kind: "image",
      width: imageWidth || 1,
      height: imageHeight || 1,
      preview: url,
      options: [{ label: "JPG", ext: "jpg", delivery: { type: "direct", url } }],
    };
  });
}

export function toText({ desc = "", contents, imagePost }: TikTokPost): string {
  const body = contents?.map((line) => line.desc ?? "").join("\n") || desc;
  return tidyText(`${imagePost?.title ?? ""}\n\n${body}`);
}
