import type { PostUrl } from "../../shared/post-url.js";
import type { Delivery, ImageExt, MediaItem, MediaOption, Post } from "../../shared/types.js";
import { viaProxy } from "../../shared/via-proxy.js";
import { toAudioOption, withAudio } from "../audio.js";
import { PostError } from "../errors.js";
import { findStreams } from "../hls.js";
import { inspectMp4, type Mp4Info } from "../mp4.js";
import type { Capabilities } from "../provider.js";
import { tidyText } from "../text.js";
import { BROWSER } from "../user-agent.js";

/** Pinterest sometimes asks a visitor to log in, then answers when asked again. More tries could prolong a block. */
const ATTEMPTS = 3;

interface ImageFile {
  url: string;
  width?: number;
  height?: number;
}

type Images = Record<string, ImageFile | undefined>;

interface Video {
  video_list?: Record<string, { url: string; thumbnail?: string }> | null;
}

/** The parts we use of the data behind a pin's page. */
export interface Pin {
  title?: string | null;
  description?: string | null;
  closeup_unified_description?: string | null;
  pinner?: { username?: string } | null;
  /** Who made the pin, when someone else saved it. */
  native_creator?: { username?: string } | null;
  images?: Images | null;
  videos?: Video | null;
  carousel_data?: { carousel_slots?: { images?: Images }[] } | null;
  /** Newer pins keep their media here, even when there's only one page. */
  story_pin_data?: { pages?: { blocks?: { image?: { images?: Images } | null; video?: Video | null }[] }[] } | null;
}

/** A picture or video in the pin, before its files are looked up. */
export type Part = { video: Video; cover?: ImageFile } | { image: ImageFile; preview: ImageFile };

export async function pinterest({ id, url }: PostUrl, { proxy }: Capabilities): Promise<Post> {
  const pinId = id ?? (await followShortLink(url));
  const pin = await fetchPin(pinId);
  const items = await Promise.all(
    toParts(pin).map((part) => ("video" in part ? toVideo(part, proxy) : toImage(part, proxy))),
  );
  return {
    platform: "pinterest",
    id: pinId,
    author: pin.native_creator?.username ?? pin.pinner?.username ?? "pinterest",
    text: toText(pin),
    items: items.filter((item) => item !== null),
  };
}

async function followShortLink(url: string): Promise<string> {
  const code = new URL(url).pathname.slice(1);
  const response = await fetch(`https://api.pinterest.com/url_shortener/${code}/redirect/`, {
    redirect: "manual",
    signal: AbortSignal.timeout(5000),
  });
  const id = response.headers.get("location")?.match(/\/pin\/(?:[^/]*--)?(\d+)/)?.[1];
  if (!id) throw new PostError("This link doesn’t lead to a pin.", 404);
  return id;
}

async function fetchPin(id: string): Promise<Pin> {
  const data = JSON.stringify({ options: { id, field_set_key: "unauth_react_main_pin" } });
  const url = `https://www.pinterest.com/resource/PinResource/get/?${new URLSearchParams({ data })}`;
  let status = 0;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const response = await fetch(url, {
      headers: { "User-Agent": BROWSER, "X-Pinterest-PWS-Handler": "www/[username].js" },
      signal: AbortSignal.timeout(6000),
    });
    status = response.status;
    if (response.ok) {
      const answer = (await response.json()) as { resource_response?: { data?: Pin | null } };
      if (answer.resource_response?.data) return answer.resource_response.data;
    }
    await response.body?.cancel().catch(() => {});
    if (status !== 403 && status < 500) break;
  }
  if (status === 404) throw new PostError("This pin doesn’t exist. It may be deleted or private.", 404);
  if (status === 403) throw new PostError("Pinterest is asking this server to log in. Try again later.", 502);
  throw new Error(`Pinterest returned ${status}`);
}

/** Titles and descriptions often repeat each other. */
function toText({ title, closeup_unified_description, description }: Pin): string {
  const heading = title?.trim() ?? "";
  const body = (closeup_unified_description ?? description)?.trim() ?? "";
  return tidyText(body.startsWith(heading) ? body : heading.startsWith(body) ? heading : `${heading} – ${body}`);
}

export function toParts(pin: Pin): Part[] {
  const cover = pin.images?.orig;
  if (hasFiles(pin.videos)) return [{ video: pin.videos, cover }];

  const blocks = (pin.story_pin_data?.pages ?? []).flatMap((page) => page.blocks ?? []);
  const media = blocks.flatMap<Part>(({ video, image }) => {
    if (hasFiles(video)) return { video, cover: image?.images?.originals ?? cover };
    return toPicture(image?.images) ?? [];
  });
  const isPicture = media.length === 1 && "image" in media[0]!;
  // Only the pin itself has the right link to the original, so pages are for when there's more to show.
  if (media.length > 0 && !isPicture) return media;

  const slides = (pin.carousel_data?.carousel_slots ?? []).flatMap((slot) => toPicture(slot.images) ?? []);
  if (slides.length > 1) return slides;
  return toPicture(pin.images) ?? [];
}

function hasFiles(video: Video | null | undefined): video is Video {
  return Object.keys(video?.video_list ?? {}).length > 0;
}

function toPicture(images: Images | null | undefined): [Part] | null {
  const preview = images?.["736x"] ?? images?.["564x"] ?? images?.["474x"];
  const original = images?.orig ?? images?.originals;
  const image = original ?? (preview && { ...preview, url: preview.url.replace(/\/\d+x\//, "/originals/") });
  return image ? [{ image, preview: preview ?? image }] : null;
}

async function toImage({ image, preview }: Extract<Part, { image: ImageFile }>, proxy: boolean): Promise<MediaItem> {
  const original = await findOriginal(image.url);
  const url = original?.url ?? preview.url;
  const found = url.match(/\.(png|webp|gif)$/)?.[1] as ImageExt | "gif" | undefined;
  const ext = found ?? "jpg";
  return {
    kind: "image",
    width: image.width || 1,
    height: image.height || 1,
    // Smaller copies of GIFs don't move. Without buttons, the preview is also what people save.
    preview: ext === "gif" || !proxy ? url : preview.url,
    options: proxy
      ? [{ label: ext.toUpperCase(), ext, size: original?.size, delivery: { type: "direct", url: viaProxy(url) } }]
      : [],
  };
}

/** Links to originals often end in `.jpg` when the file is really something else. */
async function findOriginal(url: string): Promise<{ url: string; size?: number } | null> {
  const listed = await checkFile(url);
  if (listed) return listed;
  const others = ["jpg", "png", "webp", "gif"].map((ext) => checkFile(url.replace(/\.\w+$/, `.${ext}`)));
  return (await Promise.all(others)).find((file) => file !== null) ?? null;
}

async function checkFile(url: string): Promise<{ url: string; size?: number } | null> {
  const response = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(5000) }).catch(() => null);
  return response?.ok ? { url, size: Number(response.headers.get("content-length")) || undefined } : null;
}

async function toVideo({ video, cover }: Extract<Part, { video: Video }>, proxy: boolean): Promise<MediaItem | null> {
  const listed = Object.values(video.video_list ?? {});
  const playlist = listed.find(({ url }) => url.endsWith(".m3u8"))?.url;
  const [files, streams] = await Promise.all([
    Promise.all(mp4Links(listed.map(({ url }) => url)).map(inspectMp4)),
    // Newer playlists keep the sound separately, but those videos have enough MP4 files.
    playlist && !isNewer(playlist) ? findStreams(playlist) : [],
  ]);
  const mp4s = files.filter((file) => file !== null);
  const { width, height } = mp4s.find((file) => file.width) ?? streams[0] ?? { width: 16, height: 9 };
  if (mp4s.length === 0 && streams.length === 0) return null;
  const item: MediaItem = {
    kind: "video",
    width,
    height,
    poster: listed.find(({ thumbnail }) => thumbnail)?.thumbnail ?? cover?.url,
    preview: mp4s[0]?.url ?? playlist!,
    options: toOptions(mp4s, streams, proxy),
  };
  // Like with other files, the browser can only read these through us.
  if (!proxy) return item;
  if (mp4s[0]) return withAudio(item, { urls: [mp4s[0].url], toLink: viaProxy });
  const stream = item.options[0]?.delivery;
  if (stream?.type === "stream") item.options.push(toAudioOption(stream));
  return item;
}

function isNewer(url: string): boolean {
  return url.includes("/videos/iht/");
}

/** Newer videos come in several sizes, but the pin lists only one of them, or none. */
export function mp4Links(listed: string[]): string[] {
  const newer = listed.find(isNewer);
  if (newer) {
    const name = newer.match(/((?:\w\w\/){3}[0-9a-f]{32})/)?.[1];
    return ["1080w", "720w", "540w", "360w"].map((size) => `https://v1.pinimg.com/videos/iht/expMp4/${name}_${size}.mp4`);
  }
  // Older ones can list several files of the same size, and this is the best of them.
  const best = listed.find((url) => url.includes("/720p/")) ?? listed.findLast((url) => url.endsWith(".mp4"));
  return best ? [best] : [];
}

export function toOptions(
  files: Mp4Info[],
  streams: { width: number; height: number; url: string }[],
  proxy: boolean,
): MediaOption[] {
  const options = new Map<number, MediaOption>();
  for (const { width, height, size, url } of files) {
    const side = Math.min(width, height);
    const label = side ? `${side}p` : "MP4";
    const delivery: Delivery = proxy ? { type: "direct", url: viaProxy(url) } : { type: "open", url };
    options.set(side || Infinity, { label, ext: "mp4", size, delivery });
  }
  // These can only be put together by a page that can read them.
  for (const { width, height, url } of proxy ? streams : []) {
    const side = Math.min(width, height);
    // There are many sizes in between. These are enough.
    if (options.has(side) || ![360, 480, 720, 1080].includes(side)) continue;
    options.set(side, { label: `${side}p`, ext: "mp4", delivery: { type: "stream", url: viaProxy(url) } });
  }
  return [...options].sort(([a], [b]) => b - a).map(([, option]) => option);
}
