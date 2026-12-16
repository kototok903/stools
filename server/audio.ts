import { ADTS, Input, MP3, MP4, UrlSource } from "mediabunny";
import type { AudioSource, MediaItem, MediaOption } from "../shared/types.js";

interface Sound {
  /** Left out when it can't be read. */
  kbps?: number;
}

interface Choices {
  /** Files with the same sound, at different qualities. The item's best file if left out. */
  urls?: string[];
  /** Changes the link that the browser gets. */
  toLink?: (url: string) => string;
  inspect?: typeof inspectAudio;
}

/** Adds an option to save only the sound, from the file where it's best. Silent videos don't get one. */
export async function withAudio(item: MediaItem, choices: Choices = {}): Promise<MediaItem> {
  const { urls = directUrls(item).slice(0, 1), toLink = (url) => url, inspect = inspectAudio } = choices;
  const canHaveSound = item.kind === "video" || item.kind === "audio";
  if (!canHaveSound || item.options.some(({ delivery }) => delivery.type === "audio")) return item;

  const sounds = await Promise.all(urls.map(async (url) => ({ url, sound: await inspect(url) })));
  const best = sounds
    .flatMap(({ url, sound }) => (sound ? { url, ...sound } : []))
    .sort((a, b) => (b.kbps ?? 0) - (a.kbps ?? 0))[0];
  if (!best) return item;
  const option = toAudioOption({ type: "direct", url: toLink(best.url) }, { kbps: best.kbps });
  return { ...item, options: [...item.options, option] };
}

function directUrls({ options }: MediaItem): string[] {
  return options.flatMap(({ delivery }) => (delivery.type === "direct" ? delivery.url : []));
}

export function toAudioOption(source: AudioSource, details: Pick<MediaOption, "size" | "kbps"> = {}): MediaOption {
  return { label: "Audio", ext: "m4a", ...details, delivery: { type: "audio", source } };
}

/** Reads a file's sound quality, which takes only a small part of the file. Returns null if the file is silent. */
export async function inspectAudio(url: string): Promise<Sound | null> {
  const input = new Input({
    source: new UrlSource(url, { getRetryDelay: () => null, handleUnhandledError: () => {} }),
    formats: [MP4, MP3, ADTS],
  });
  // Also stops the download, which could otherwise go on for files that don't start with their details.
  const timer = setTimeout(() => input.dispose(), 4000);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) return null;
    const { averageBitrate } = await track.computePacketStats(200);
    return { kbps: Math.round(averageBitrate / 1000) || undefined };
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
    input.dispose();
  }
}
