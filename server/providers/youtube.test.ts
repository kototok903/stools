import { expect, test } from "bun:test";
import { explain } from "../yt-dlp";
import { toPost } from "./youtube";

const audio = { vcodec: "none", protocol: "https", width: null, height: null };
const video = { acodec: "none", protocol: "https", width: 1920, height: 1080, format_note: "1080p", dynamic_range: "SDR" };
const formats = [
  { ...audio, format_id: "140-drc", acodec: "mp4a.40.2", format_note: "medium, DRC", filesize: 10, tbr: 130 },
  { ...audio, format_id: "140", acodec: "mp4a.40.2", filesize: 10, tbr: 129 },
  { ...audio, format_id: "251", acodec: "opus", filesize: 12, tbr: 140 },
  { ...audio, format_id: "258", acodec: "mp4a.40.2", audio_channels: 6, filesize: 30, tbr: 380 },
  { ...video, format_id: "299", vcodec: "avc1.64002A", filesize: 200 },
  { ...video, format_id: "399", vcodec: "av01.0.09M.08", filesize: 100 },
  { ...video, format_id: "312", vcodec: "avc1.64002A", protocol: "m3u8_native" },
  { ...video, format_id: "315", vcodec: "vp9", height: 2160, width: 3840, format_note: "2160p60", filesize: 900 },
  { ...video, format_id: "401", vcodec: "av01.0.13M.08", height: 2160, width: 3840, format_note: "2160p60", filesize: 700 },
  { ...video, format_id: "701", vcodec: "av01.0.13M.10", height: 2160, width: 3840, dynamic_range: "HDR10", filesize: 800 },
  { ...video, format_id: "18", vcodec: "avc1.42001E", acodec: "mp4a.40.2", width: 640, height: 360, format_note: "360p" },
];

test("offers one compatible file per quality, sized with its audio", () => {
  const { items } = toPost({ id: "dQw4w9WgXcQ", formats });
  expect(items[0]?.options.map(({ label, size, delivery }) => [label, size, delivery])).toEqual([
    ["2160p60", 710, { type: "server", url: "/api/prepare?id=dQw4w9WgXcQ&format=401%2B140" }],
    ["1080p", 210, { type: "server", url: "/api/prepare?id=dQw4w9WgXcQ&format=299%2B140" }],
    ["360p", undefined, { type: "server", url: "/api/prepare?id=dQw4w9WgXcQ&format=18" }],
  ]);
});

test("prefers the original audio over dubs", () => {
  const dub = { ...formats[1]!, format_id: "140-1", tbr: 200, language_preference: -1 };
  const original = { ...formats[2]!, format_id: "251-0", language_preference: 10 };
  const [item] = toPost({ id: "dQw4w9WgXcQ", formats: [dub, original, formats[4]!] }).items;
  expect(item?.options[0]?.delivery).toMatchObject({ url: expect.stringContaining("299%2B251-0") });
});

test("explains live and upcoming videos", () => {
  expect(() => toPost({ id: "a", live_status: "is_live" })).toThrow("live stream");
  expect(() => toPost({ id: "a", live_status: "is_upcoming" })).toThrow("hasn’t started");
});

test("translates yt-dlp's errors", () => {
  expect(explain("ERROR: [youtube] a: Sign in to confirm you’re not a bot.")).toContain("thinks this server is a bot");
  expect(explain("ERROR: [youtube] a: Private video. Sign in if you've been granted access")).toContain("private");
  expect(explain("ERROR: [youtube] a: Sign in to confirm your age")).toContain("age-restricted");
  expect(explain("ERROR: something new")).toContain("may need an update");
});
