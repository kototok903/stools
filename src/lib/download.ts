import type { AudioSource, MediaOption, PrepareEvent } from "../../shared/types";
import type { Status } from "../components/status-bar";
import type { AudioDetails } from "./audio";
import { fetchMedia } from "./fetch-media";
import { formatSize } from "./format";

type Report = (status: Status) => void;

/** What to write in a sound file. The cover is a link, and can have more around it than the square that's wanted. */
export interface AudioInfo extends Omit<AudioDetails, "cover"> {
  cover?: string;
  hasSquareCover?: boolean;
}

/**
 * Downloads an option and, if needed, converts it. The converters load only when used.
 * Returns a link instead when the server made the file, so the browser can download it without
 * holding it all in memory.
 */
export async function createFile(
  option: MediaOption,
  audioInfo: AudioInfo,
  signal: AbortSignal,
  report: Report,
): Promise<Blob | string> {
  const { label, delivery } = option;

  if (delivery.type === "direct") {
    const [file] = await download([delivery.url], label, signal, report);
    return file!;
  }

  if (delivery.type === "server") return prepare(delivery.url, label, signal, report);

  if (delivery.type === "merge") {
    const converter = import("./merge");
    const urls = delivery.audio ? [delivery.video, delivery.audio] : [delivery.video];
    const [video, audio] = await download(urls, label, signal, report);
    return (await converter).mergeTracks(video!, audio);
  }

  if (delivery.type === "stream") {
    const converter = import("./merge");
    const video = await downloadStream(delivery.url, label, signal, report);
    return (await converter).mergeTracks(video);
  }

  if (delivery.type === "audio") {
    const converter = import("./audio");
    const { cover: coverUrl, hasSquareCover = false, ...details } = audioInfo;
    const [file, cover] = await Promise.all([
      downloadSource(delivery.source, label, signal, report),
      coverUrl ? converter.then(({ loadCover }) => loadCover(coverUrl, hasSquareCover, signal)) : undefined,
    ]);
    return (await converter).extractAudio(file, { ...details, cover });
  }

  const converter = import("./gif");
  const [video] = await download([delivery.url], label, signal, report);
  return (await converter).makeGif(video!, signal, (progress) =>
    report({ text: `Making the GIF: ${Math.round(progress * 100)}%`, progress }),
  );
}

async function downloadSource(source: AudioSource, label: string, signal: AbortSignal, report: Report): Promise<Blob> {
  if (source.type === "stream") return downloadStream(source.url, label, signal, report);
  const url = source.type === "server" ? await prepare(source.url, label, signal, report) : source.url;
  const [file] = await download([url], label, signal, report);
  return file!;
}

/** Downloads all parts of a video that's split into many files. */
async function downloadStream(url: string, label: string, signal: AbortSignal, report: Report): Promise<Blob> {
  const playlistUrl = new URL(url, location.href);
  const playlist = await (await request(playlistUrl.href, signal)).text();
  const parts = playlist.split(/\r?\n/).filter((line) => line && !line.startsWith("#"));
  return new Blob(await download(parts.map((part) => new URL(part, playlistUrl).href), label, signal, report));
}

async function download(urls: string[], label: string, signal: AbortSignal, report: Report): Promise<Blob[]> {
  const responses = await Promise.all(urls.map((url) => request(url, signal)));
  const sizes = responses.map(fileSize);
  const total = sizes.every(Boolean) ? sizes.reduce((sum, size) => sum + size, 0) : 0;

  let loaded = 0;
  let lastReport = 0;
  return Promise.all(
    responses.map(async (response) => {
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      const reader = response.body!.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.length;
        if (performance.now() - lastReport < 50 && loaded < total) continue;
        lastReport = performance.now();
        report(savingStatus(label, loaded, total));
      }
      return new Blob(chunks, { type: response.headers.get("content-type") ?? "" });
    }),
  );
}

/** Our server's answers can lack the usual header. */
export function fileSize({ headers }: Response): number {
  return Number(headers.get("content-length") ?? headers.get("x-file-size"));
}

function savingStatus(label: string, loaded: number, total: number): Status {
  return {
    text: `Saving ${label}: ${formatSize(loaded)}${total ? ` of ${formatSize(total)}` : ""}`,
    progress: total ? Math.min(loaded / total, 1) : 0,
  };
}

async function prepare(url: string, label: string, signal: AbortSignal, report: Report): Promise<string> {
  const response = await fetch(url, { method: "POST", signal }).catch(() => null);
  if (!response?.ok) throw new Error("Couldn’t reach STools. Check your connection and try again.");

  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) throw new Error("The server stopped before the file was ready. Try again.");
    const lines = (text + decoder.decode(value, { stream: true })).split("\n");
    text = lines.pop() ?? "";
    for (const line of lines) {
      const event = JSON.parse(line) as PrepareEvent;
      if (event.type === "file") return event.url;
      if (event.type === "error") throw new Error(event.error);
      if (event.type === "joining") report({ text: "Putting video and sound together…", progress: 1 });
      else report(savingStatus(label, event.loaded, event.total));
    }
  }
}

async function request(url: string, signal: AbortSignal): Promise<Response> {
  const response = await fetchMedia(url, { signal });
  if (!response.ok) throw new Error("The download failed. Press “Get it” for a fresh link and try again.");
  return response;
}

export function saveFile(file: Blob | string, name: string) {
  const link = document.createElement("a");
  link.href = typeof file === "string" ? file : URL.createObjectURL(file);
  link.download = name;
  link.click();
  // Some browsers start reading the file only after the click has finished.
  if (typeof file !== "string") setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
