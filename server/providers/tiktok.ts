import type { PostUrl } from "../../shared/post-url.js";
import type { MediaItem, Post } from "../../shared/types.js";
import { withAudio } from "../audio.js";
import { PostError } from "../errors.js";
import { tidyText } from "../text.js";
import { BROWSER } from "../user-agent.js";
import { type Codec, isH264, pickVersions, type Version, versionLabel } from "../versions.js";

/** The parts we use of the post data embedded in a page. */
export interface TikTokPost {
  desc?: string;
  /** The same text as `desc`, but split into lines. */
  contents?: { desc?: string }[] | null;
  author?: { uniqueId?: string } | null;
  video?: { cover?: string; bitrateInfo?: VideoFile[] | null } | null;
  music?: { title?: string; authorName?: string; playUrl?: string; coverLarge?: string } | null;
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

/** A version with its file. */
type File = Version & { url: string; size?: number };

interface PageData {
  __DEFAULT_SCOPE__?: {
    "webapp.video-detail"?: { statusCode?: number; itemInfo?: { itemStruct?: TikTokPost } };
  };
}

export async function tiktok({ id, url }: PostUrl): Promise<Post> {
  const postId = id ?? (await followShortLink(url));
  const post = await fetchPost(postId);
  const files = await Promise.all(toFiles(post.video?.bitrateInfo ?? []).map(withFileLink));
  const items = files.length > 0 ? [await toVideoWithAudio(files, post)] : await toImagesWithSound(post);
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

export function toFiles(files: VideoFile[]): File[] {
  const all = files
    .toSorted((a, b) => (b.Bitrate ?? 0) - (a.Bitrate ?? 0))
    .flatMap<File>(({ CodecType = "", PlayAddr }) => {
      // The other links only work with TikTok's cookies.
      const url = PlayAddr?.UrlList?.find((link) => link.includes("/aweme/v1/play/"));
      const codec: Codec | null = CodecType === "h264" ? "H.264" : CodecType.startsWith("h265") ? "HEVC" : null;
      if (!url || !codec) return [];
      const { Width: width = 0, Height: height = 0, DataSize } = PlayAddr!;
      return { url, width, height, size: Number(DataSize) || undefined, codec };
    });
  return pickVersions(all);
}

/** The links in the page redirect to the file. Its own link also works through our server, which doesn't follow redirects. */
async function withFileLink(file: File): Promise<File> {
  const response = await fetch(file.url, { redirect: "manual", signal: AbortSignal.timeout(5000) }).catch(() => null);
  await response?.body?.cancel();
  return { ...file, url: response?.headers.get("location") ?? file.url };
}

/** The largest version doesn't always have the best sound. */
function toVideoWithAudio(files: File[], post: TikTokPost): Promise<MediaItem> {
  return withAudio(toVideo(files, post.video?.cover), { urls: files.map(({ url }) => url) });
}

async function toImagesWithSound(post: TikTokPost): Promise<MediaItem[]> {
  const images = toImages(post);
  const sound = images.length > 0 && toSound(post);
  if (!sound) return images;
  const item = await withAudio(sound, { urls: [sound.preview] });
  return item.options.length > 0 ? [...images, item] : images;
}

/**
 * The sound that plays with photos. Videos have one too, but it isn't the same as what's heard in them:
 * it can be a longer part of the song, without the person talking over it.
 */
export function toSound({ music }: TikTokPost): MediaItem | null {
  if (!music?.playUrl) return null;
  return {
    kind: "audio",
    width: 1,
    height: 1,
    poster: music.coverLarge || undefined,
    preview: music.playUrl,
    tags: { title: music.title || undefined, artist: music.authorName || undefined },
    options: [],
  };
}

export function toVideo(files: File[], poster?: string): MediaItem {
  const best = files[0]!;
  return {
    kind: "video",
    width: best.width || 9,
    height: best.height || 16,
    poster,
    // Not every browser plays HEVC.
    preview: (files.find(isH264) ?? best).url,
    options: files.map((file) => ({
      label: versionLabel(file),
      ext: "mp4",
      size: file.size,
      delivery: { type: "direct", url: file.url },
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
