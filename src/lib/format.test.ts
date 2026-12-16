import { expect, test } from "bun:test";
import type { MediaItem, MediaOption, Post } from "../../shared/types";
import { describeAudio, fileName } from "./format";

const audio: MediaOption = { label: "Audio", ext: "m4a", delivery: { type: "audio", source: { type: "direct", url: "https://cdn/a" } } };
const item: MediaItem = { kind: "video", width: 1, height: 1, preview: "", options: [audio] };
const post: Post = { platform: "x", id: "123", author: "nasa", text: "Liftoff!\nMore soon.", items: [item] };

test("names sound files like all others", () => {
  expect(fileName(post, item, audio, "audio/mp4")).toBe("nasa-123.m4a");
  expect(fileName({ ...post, items: [item, { ...item }] }, item, audio)).toBe("nasa-123-1.m4a");
  // Some sounds on TikTok are MP3 files.
  expect(fileName(post, item, audio, "audio/mpeg")).toBe("nasa-123.mp3");
});

test("describes a post's sound by its first line and author", () => {
  expect(describeAudio(post, item, "https://x.com/i/status/123")).toEqual({
    title: "Liftoff!",
    artist: "nasa",
    comment: "https://x.com/i/status/123",
  });
  expect(describeAudio({ ...post, text: "" }, item).title).toBeUndefined();
  expect(describeAudio({ ...post, text: "long ".repeat(100) }, item).title!.length).toBeLessThanOrEqual(120);
});

test("prefers the sound's own details", () => {
  const tags = { title: "One More Time", artist: "Daft Punk", album: "Discovery", year: 2001 };
  expect(describeAudio(post, { ...item, tags }, "link")).toEqual({ ...tags, comment: "link" });
});
