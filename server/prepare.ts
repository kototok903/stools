import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import type { PrepareEvent } from "../shared/types.js";
import { PostError } from "./errors.js";
import { sizeOf, videoJson, type VideoInfo } from "./providers/youtube.js";
import { runYtDlp } from "./yt-dlp.js";

/** Each finished video gets its own folder here, named by a random ID. */
const FOLDER = join(tmpdir(), "stools");
const KEEP_TIME = 60 * 60 * 1000;

/** Downloads a YouTube video, or only its sound, to this server, reporting progress as one JSON object per line. */
export function prepareVideo(id: string, format: string): ReadableStream<Uint8Array> {
  const abort = new AbortController();
  const encoder = new TextEncoder();
  return new ReadableStream({
    async start(controller) {
      const send = (event: PrepareEvent) => {
        if (!abort.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        send({ type: "file", url: `/api/files/${await download(id, format, abort.signal, send)}` });
      } catch (error) {
        if (abort.signal.aborted) return;
        if (!(error instanceof PostError)) console.error(error);
        send({ type: "error", error: error instanceof PostError ? error.message : "Couldn’t save this video. Try again." });
      }
      if (!abort.signal.aborted) controller.close();
    },
    // The person pressed Cancel or closed the page.
    cancel: () => abort.abort(),
  });
}

async function download(
  id: string,
  format: string,
  signal: AbortSignal,
  send: (event: PrepareEvent) => void,
): Promise<string> {
  await removeOldFiles();
  const job = randomUUID();
  const folder = join(FOLDER, job);
  await mkdir(folder, { recursive: true });

  try {
    const json = await videoJson(id, signal);
    const infoFile = join(folder, "info.json");
    await writeFile(infoFile, json);

    const parts = format.split("+");
    const formats = (JSON.parse(json) as VideoInfo).formats ?? [];
    const total = formats.filter((item) => parts.includes(item.format_id)).reduce((sum, item) => sum + sizeOf(item), 0);
    const loaded = new Map<string, number>();

    await runYtDlp(
      [
        `--load-info-json=${infoFile}`,
        `--format=${format}`,
        "--merge-output-format=mp4",
        `--output=${join(folder, "video.%(ext)s")}`,
        "--no-mtime",
        "--concurrent-fragments=4",
        "--quiet",
        "--progress",
        "--newline",
        "--progress-template=download:part %(info.format_id)s %(progress.downloaded_bytes)s",
        "--progress-template=postprocess:join",
      ],
      {
        signal,
        onLine(line) {
          const [type, part, bytes] = line.trim().split(" ");
          if (type === "join") return parts.length > 1 ? send({ type: "joining" }) : undefined;
          if (type !== "part" || !part || !Number(bytes)) return;
          loaded.set(part, Number(bytes));
          send({ type: "progress", loaded: [...loaded.values()].reduce((sum, value) => sum + value, 0), total });
        },
      },
    );

    if (!(await findFile(folder))) throw new PostError("The server needs ffmpeg to put video and sound together.");
    await rm(infoFile);
    return job;
  } catch (error) {
    await rm(folder, { recursive: true, force: true });
    throw error;
  }
}

/** Separate parts that weren't joined have longer names. */
async function findFile(folder: string): Promise<string | undefined> {
  return (await readdir(folder).catch(() => [])).find((name) => name === "video.mp4" || name === "video.m4a");
}

/** Opens a finished file, or returns null if it's gone. */
export async function openFile(job: string): Promise<{ body: BodyInit; size: number; type: string } | null> {
  if (!/^[\da-f-]{36}$/.test(job)) return null;
  const name = await findFile(join(FOLDER, job));
  const path = name && join(FOLDER, job, name);
  const info = path && (await stat(path).catch(() => null));
  if (!info) return null;
  // Bun only sends the file size, which browsers need to show progress, when it's handed the file itself.
  const body = "Bun" in globalThis ? Bun.file(path) : (Readable.toWeb(createReadStream(path)) as unknown as BodyInit);
  return { body, size: info.size, type: name.endsWith(".m4a") ? "audio/mp4" : "video/mp4" };
}

async function removeOldFiles() {
  for (const name of await readdir(FOLDER).catch(() => [])) {
    const path = join(FOLDER, name);
    const info = await stat(path).catch(() => null);
    if (info && Date.now() - info.mtimeMs > KEEP_TIME) await rm(path, { recursive: true, force: true });
  }
}
