import type { MediaOption } from "../../shared/types";
import type { Status } from "../components/status-bar";
import { formatSize } from "./format";

type Report = (status: Status) => void;

/** Downloads an option and, if needed, converts it. The converters load only when used. */
export async function createFile(option: MediaOption, signal: AbortSignal, report: Report): Promise<Blob> {
  const { label, delivery } = option;

  if (delivery.type === "direct") {
    const [file] = await download([delivery.url], label, signal, report);
    return file!;
  }

  if (delivery.type === "merge") {
    const converter = import("./merge");
    const urls = delivery.audio ? [delivery.video, delivery.audio] : [delivery.video];
    const [video, audio] = await download(urls, label, signal, report);
    return (await converter).mergeTracks(video!, audio);
  }

  const converter = import("./gif");
  const [video] = await download([delivery.url], label, signal, report);
  return (await converter).makeGif(video!, signal, (progress) =>
    report({ text: `Making the GIF: ${Math.round(progress * 100)}%`, progress }),
  );
}

async function download(urls: string[], label: string, signal: AbortSignal, report: Report): Promise<Blob[]> {
  const responses = await Promise.all(urls.map((url) => request(url, signal)));
  const sizes = responses.map((response) => Number(response.headers.get("content-length")));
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
        report({
          text: `Saving ${label}: ${formatSize(loaded)}${total ? ` of ${formatSize(total)}` : ""}`,
          progress: total ? Math.min(loaded / total, 1) : 0,
        });
      }
      return new Blob(chunks, { type: response.headers.get("content-type") ?? "" });
    }),
  );
}

async function request(url: string, signal: AbortSignal): Promise<Response> {
  const response = await fetch(url, { signal }).catch(() => null);
  if (!response?.ok) throw new Error("The download failed. Press “Get it” for a fresh link and try again.");
  return response;
}

export function saveFile(file: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  // Some browsers start reading the file only after the click has finished.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
