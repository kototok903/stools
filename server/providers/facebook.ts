import type { PostUrl } from "../../shared/post-url.js";
import type { Delivery, MediaItem, Post } from "../../shared/types.js";
import { withAudio } from "../audio.js";
import { findObjects } from "../embedded-json.js";
import { PostError } from "../errors.js";
import { inspectMp4 } from "../mp4.js";
import { tidyText } from "../text.js";
import { BROWSER, SEARCH_ENGINE } from "../user-agent.js";
import { isH264, pickVersions, readCodec, type Version, versionLabel } from "../versions.js";
import { parseManifest, separateAudio } from "./meta.js";

/** Facebook also checks that the page is being opened, not requested by another site. */
const OPEN_PAGE = {
  "User-Agent": BROWSER,
  Accept: "text/html",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
};

/** The parts we use of the video embedded in a page. */
export interface FacebookVideo {
  id: string;
  width?: number | null;
  height?: number | null;
  preferred_thumbnail?: { image?: { uri?: string } | null } | null;
  videoDeliveryLegacyFields?: {
    browser_native_hd_url?: string | null;
    browser_native_sd_url?: string | null;
    dash_manifest_xml_string?: string | null;
  } | null;
}

/** The same video also appears with these, in another part of the page. */
export interface FacebookDetails {
  id: string;
  title?: { text?: string } | null;
  owner?: { name?: string } | null;
  creation_story?: {
    comet_sections?: {
      title?: { story?: { actors?: { url?: string | null }[] | null } | null } | null;
      message?: { story?: { message?: { text?: string } | null } | null } | null;
    } | null;
  } | null;
}

/** A version with its files. */
type File = Version & { size?: number; delivery: Extract<Delivery, { type: "direct" | "merge" }> };

export async function facebook({ id, url }: PostUrl): Promise<Post> {
  const videoId = id ?? (await followShareLink(url));
  // All kinds of video links have this address too, and it always answers with the same page.
  const pageUrl = `https://www.facebook.com/watch/?v=${videoId}`;
  const [page, embedded] = await Promise.all([fetchPage(pageUrl), findEmbeddedFiles(pageUrl)]);

  const { video, details } = readPage(page, videoId);
  if (!video) {
    throw new PostError("Facebook won’t show this video. It may be deleted, live, private or only visible when signed in.", 404);
  }
  const files = await findFiles(video, embedded);
  if (files.length === 0) throw new PostError("Facebook won’t give out this video’s files.", 404);
  const item = toItem(video, files);
  const { audio } = parseManifest(video.videoDeliveryLegacyFields?.dash_manifest_xml_string ?? "");
  if (audio) item.options.push(separateAudio({ ...audio, size: audio.size ?? (await fileSize(audio.url)) }));
  return {
    platform: "facebook",
    id: videoId,
    author: toAuthor(details),
    text: tidyText(details?.creation_story?.comet_sections?.message?.story?.message?.text ?? details?.title?.text ?? ""),
    items: [await withAudio(item)],
  };
}

async function followShareLink(url: string): Promise<string> {
  const response = await fetch(url, { headers: OPEN_PAGE, signal: AbortSignal.timeout(6000) });
  await response.body?.cancel();
  const id = response.url.match(/\/(?:videos|reel)\/(?:[^/?]+\/)?(\d+)/)?.[1] ?? response.url.match(/[?&]v=(\d+)/)?.[1];
  if (!id) throw new PostError("This link doesn’t lead to a video. From Facebook, only videos and reels can be saved.", 404);
  return id;
}

async function fetchPage(url: string): Promise<string> {
  const response = await fetch(url, { headers: OPEN_PAGE, signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error(`Facebook returned ${response.status}`);
  return response.text();
}

/**
 * The page itself often has larger sizes only as AV1 or VP9. The player for other sites has them as H.264,
 * if it's loaded by a search engine. Not every video allows that player.
 */
async function findEmbeddedFiles(pageUrl: string): Promise<string[]> {
  try {
    const response = await fetch(`https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(pageUrl)}`, {
      headers: { "User-Agent": SEARCH_ENGINE },
      signal: AbortSignal.timeout(6000),
    });
    return readPlayer(await response.text());
  } catch {
    return [];
  }
}

export function readPlayer(html: string): string[] {
  return [...html.matchAll(/"(?:hd|sd)_src":("[^"]+")/g)].map(([, json]) => JSON.parse(json!) as string);
}

/** The page can also hold suggested videos, so match on the video's own ID. */
export function readPage(html: string, id: string): { video?: FacebookVideo; details?: FacebookDetails } {
  let video: FacebookVideo | undefined;
  let details: FacebookDetails | undefined;
  for (const found of findObjects(html, id) as Iterable<FacebookVideo & FacebookDetails>) {
    if (found.id !== id) continue;
    if (found.videoDeliveryLegacyFields) video ??= found;
    if (found.owner?.name && found.creation_story?.comet_sections) details ??= found;
  }
  return { video, details };
}

async function findFiles({ videoDeliveryLegacyFields: fields }: FacebookVideo, embedded: string[]): Promise<File[]> {
  const listed = [fields?.browser_native_hd_url, fields?.browser_native_sd_url, ...embedded].filter((url) => !!url);
  const readyMade = (await Promise.all([...new Set(listed as string[])].map(inspectMp4)))
    .filter((file) => file !== null)
    .sort((a, b) => b.size - a.size)
    .map<File>(({ url, ...file }) => ({ ...file, codec: file.codec ?? "H.264", delivery: { type: "direct", url } }));

  const { tracks, audio } = readTracks(fields?.dash_manifest_xml_string ?? "");
  const picked = pickVersions([...readyMade, ...tracks]);
  if (!picked.some(({ delivery }) => delivery.type === "merge")) return picked;

  const audioSize = audio ? fileSize(audio) : 0;
  return Promise.all(
    picked.map(async (file) => {
      if (file.delivery.type !== "merge") return file;
      const sizes = await Promise.all([fileSize(file.delivery.video), audioSize]);
      return sizes.includes(undefined) ? file : { ...file, size: sizes[0]! + sizes[1]! };
    }),
  );
}

/** Reads the separate video tracks, best first. */
export function readTracks(manifest: string): { tracks: File[]; audio?: string } {
  const { videos, audio } = parseManifest(manifest);
  const tracks = videos
    .sort((a, b) => b.bitrate - a.bitrate)
    .flatMap<File>(({ url, width, height, codecs }) => {
      const codec = readCodec(codecs);
      return codec ? { width, height, codec, delivery: { type: "merge", video: url, audio: audio?.url } } : [];
    });
  return { tracks, audio: audio?.url };
}

async function fileSize(url: string): Promise<number | undefined> {
  const response = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(5000) }).catch(() => null);
  return (response?.ok && Number(response.headers.get("content-length"))) || undefined;
}

export function toItem(video: FacebookVideo, files: File[]): MediaItem {
  const playable = files.filter(({ delivery }) => delivery.type === "direct");
  const preview = (playable.find(isH264) ?? playable[0] ?? files[0]!).delivery;
  return {
    kind: "video",
    width: video.width || files[0]!.width || 16,
    height: video.height || files[0]!.height || 9,
    poster: video.preferred_thumbnail?.image?.uri,
    preview: preview.type === "direct" ? preview.url : preview.video,
    options: files.map((file) => ({ label: versionLabel(file), ext: "mp4", size: file.size, delivery: file.delivery })),
  };
}

/** People without a username have a link with their name and a number instead. */
export function toAuthor(details?: FacebookDetails): string {
  const link = details?.creation_story?.comet_sections?.title?.story?.actors?.[0]?.url;
  const username = link?.match(/^https:\/\/www\.facebook\.com\/([\w.]+)\/?$/)?.[1];
  return username ?? details?.owner?.name ?? "facebook";
}
