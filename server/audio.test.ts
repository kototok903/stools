import { afterEach, expect, spyOn, test } from "bun:test";
import type { MediaItem } from "../shared/types";
import * as audio from "./audio";

const video: MediaItem = {
  kind: "video",
  width: 16,
  height: 9,
  preview: "https://cdn/a.mp4",
  options: [{ label: "720p", ext: "mp4", delivery: { type: "direct", url: "https://cdn/a.mp4" } }],
};

/** Bitrates by file name. Null is for silent files, and undefined for ones that can't be read. */
const inspect = (files: Record<string, number | null | undefined>) => async (url: string) => {
  const kbps = files[url.split("/").pop()!];
  return kbps === null ? null : { kbps };
};

const added = async (files: Record<string, number | null | undefined>, urls?: string[]) =>
  (await audio.withAudio(video, { urls, inspect: inspect(files) })).options.slice(1);

test("takes the sound out of a video", async () => {
  expect(await added({ "a.mp4": 129 })).toEqual([
    { label: "Audio", ext: "m4a", kbps: 129, delivery: { type: "audio", source: { type: "direct", url: "https://cdn/a.mp4" } } },
  ]);
});

test("uses the file with the best sound", async () => {
  const urls = ["https://cdn/1080.mp4", "https://cdn/720.mp4", "https://cdn/576.mp4"];
  expect(await added({ "1080.mp4": undefined, "720.mp4": 32, "576.mp4": 64 }, urls)).toMatchObject([
    { kbps: 64, delivery: { source: { url: "https://cdn/576.mp4" } } },
  ]);
});

test("offers no sound for silent videos", async () => {
  expect(await added({ "a.mp4": null })).toEqual([]);
});

test("still offers sound when the file can't be checked", async () => {
  const [option] = await added({});
  expect(option).toMatchObject({ label: "Audio" });
  expect(option?.kbps).toBeUndefined();
});

test("leaves other items alone", async () => {
  const gif: MediaItem = { ...video, kind: "gif" };
  expect(await audio.withAudio(gif, { inspect: inspect({ "a.mp4": 1 }) })).toBe(gif);
  const done: MediaItem = { ...video, options: [audio.toAudioOption({ type: "direct", url: "https://cdn/sound" })] };
  expect(await audio.withAudio(done, { inspect: inspect({ "a.mp4": 1 }) })).toBe(done);
});

afterEach(() => spyOn(globalThis, "fetch").mockRestore());

test("doesn't fail when a file can't be loaded", async () => {
  spyOn(globalThis, "fetch").mockImplementation((async () => new Response("", { status: 403 })) as unknown as typeof fetch);
  expect(await audio.inspectAudio("https://cdn/a.mp4")).toEqual({});
});
