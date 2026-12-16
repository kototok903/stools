import type { PostUrl } from "../../shared/post-url.js";
import type { MediaOption, Post } from "../../shared/types.js";
import { PostError } from "../errors.js";
import type { Capabilities } from "../provider.js";
import { runYtDlp } from "../yt-dlp.js";

/** The parts we use of yt-dlp's video description. */
export interface VideoInfo {
  id: string;
  title?: string;
  channel?: string;
  uploader_id?: string;
  width?: number;
  height?: number;
  thumbnail?: string;
  live_status?: string;
  formats?: Format[];
}

interface Format {
  format_id: string;
  ext?: string;
  width?: number | null;
  height?: number | null;
  fps?: number | null;
  format_note?: string | null;
  vcodec?: string | null;
  acodec?: string | null;
  protocol?: string;
  filesize?: number | null;
  filesize_approx?: number | null;
  tbr?: number | null;
  dynamic_range?: string | null;
  audio_channels?: number | null;
  language_preference?: number | null;
}

/** Lookups are slow and their links last for hours, so saving reuses the lookup that came before it. */
const CACHE_TIME = 60 * 60 * 1000;
const CACHE_SIZE = 20;
const cache = new Map<string, { json: string; time: number }>();

export async function youtube({ id }: PostUrl, { proxy, ytDlp }: Capabilities): Promise<Post> {
  if (!proxy) throw new PostError("YouTube videos don’t work here: they’d have to pass through the server, which is turned off.");
  if (!ytDlp) throw new PostError("YouTube videos don’t work here: this server can’t run yt-dlp.");
  return toPost(JSON.parse(await videoJson(id!, AbortSignal.timeout(60_000))));
}

/** yt-dlp's full description of a video, as text so it can be handed back to yt-dlp. */
export async function videoJson(id: string, signal: AbortSignal): Promise<string> {
  const cached = cache.get(id);
  if (cached && Date.now() - cached.time < CACHE_TIME) return cached.json;

  const json = await runYtDlp(["--dump-single-json", `https://www.youtube.com/watch?v=${id}`], { signal });
  cache.delete(id);
  cache.set(id, { json, time: Date.now() });
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  return json;
}

export function toPost(info: VideoInfo): Post {
  if (info.live_status === "is_upcoming") throw new PostError("This video hasn’t started yet.");
  if (info.live_status === "is_live") throw new PostError("This is a live stream. Try again once it has ended.");

  const options = toOptions(info);
  return {
    platform: "youtube",
    id: info.id,
    author: (info.uploader_id ?? info.channel ?? "youtube").replace(/^@/, ""),
    text: info.title ?? "",
    items:
      options.length === 0
        ? []
        : [
            {
              kind: "video",
              width: info.width || 16,
              height: info.height || 9,
              poster: info.thumbnail,
              preview: `https://www.youtube-nocookie.com/embed/${info.id}`,
              isEmbed: true,
              options,
            },
          ],
  };
}

/** YouTube keeps most qualities as separate video and audio, in several codecs. Picks one pair per quality. */
function toOptions({ id, formats = [] }: VideoInfo): MediaOption[] {
  const usable = formats.filter((format) => !format.protocol?.startsWith("m3u8") && format.protocol !== "mhtml");
  const audio = usable
    .filter((format) => !has(format.vcodec) && has(format.acodec) && !format.format_note?.includes("DRC"))
    .sort((a, b) => audioRank(b) - audioRank(a) || (b.tbr ?? 0) - (a.tbr ?? 0))[0];

  const best = new Map<string, Format>();
  for (const format of usable) {
    if (!has(format.vcodec) || !format.width || !format.height) continue;
    if (format.dynamic_range && format.dynamic_range !== "SDR") continue;
    if (!has(format.acodec) && !audio) continue;
    const label = qualityLabel(format);
    const current = best.get(label);
    if (!current || videoRank(format) > videoRank(current)) best.set(label, format);
  }

  return [...best]
    .sort(([a, x], [b, y]) => parseInt(b) - parseInt(a) || (y.fps ?? 0) - (x.fps ?? 0))
    .map(([label, video]) => {
      const parts = has(video.acodec) ? [video] : [video, audio!];
      const format = parts.map((part) => part.format_id).join("+");
      const sizes = parts.map(sizeOf);
      return {
        label,
        ext: "mp4",
        size: sizes.every(Boolean) ? sizes.reduce((sum, size) => sum + size, 0) : undefined,
        delivery: { type: "server", url: `/api/prepare?${new URLSearchParams({ id, format })}` },
      };
    });
}

const has = (codec?: string | null) => Boolean(codec && codec !== "none");

export const sizeOf = (format: Pick<Format, "filesize" | "filesize_approx">) =>
  format.filesize ?? format.filesize_approx ?? 0;

/** YouTube's own name for the quality, e.g. "1080p60". It's smarter than the height for wide and tall videos. */
function qualityLabel({ format_note, width, height, fps }: Format): string {
  const name = format_note?.match(/^\d+p\d*/)?.[0];
  return name ?? `${Math.min(width!, height!)}p${fps && fps > 30 ? Math.round(fps) : ""}`;
}

/** Prefers the original language, then plain stereo AAC, which plays everywhere. */
function audioRank({ language_preference, acodec, audio_channels }: Format): number {
  const isAac = acodec?.startsWith("mp4a") ?? false;
  return (language_preference ?? -1) * 10 + (isAac ? 2 : 0) + ((audio_channels ?? 2) <= 2 ? 4 : 0);
}

/** H.264 plays everywhere but stops at 1080p. Above that AV1 fits MP4 files better than VP9. */
function videoRank({ vcodec, acodec }: Format): number {
  const codec = vcodec?.startsWith("avc1") ? 4 : vcodec?.startsWith("av01") ? 2 : 0;
  return codec + (has(acodec) ? 0 : 1);
}
