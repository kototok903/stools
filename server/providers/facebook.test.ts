import { expect, test } from "bun:test";
import { readPage, readPlayer, readTracks, toAuthor, toItem } from "./facebook";

const script = (data: object) => `<script type="application/json" data-sjs>${JSON.stringify(data)}</script>`;
const details = (id: string, url: string) => ({
  id,
  owner: { name: "NASA - National" },
  creation_story: { comet_sections: { title: { story: { actors: [{ url }] } } } },
});

test("finds the linked video among suggested ones", () => {
  const video = (id: string) => ({ id, videoDeliveryLegacyFields: { browser_native_sd_url: `https://cdn/${id}.mp4` } });
  const own = details("22", "https://www.facebook.com/NASA");
  const html = script({ related: [video("11"), { page: "22" }] }) + script({ a: { b: [video("22")] } }) + script({ own });
  expect(readPage(html, "22")).toEqual({ video: video("22"), details: own });
  expect(readPage(html, "33")).toEqual({ video: undefined, details: undefined });
});

test("shows usernames where there is one", () => {
  expect(toAuthor(details("1", "https://www.facebook.com/NASA"))).toBe("NASA");
  expect(toAuthor(details("1", "https://www.facebook.com/people/Some-One/615646/"))).toBe("NASA - National");
  expect(toAuthor(details("1", "https://www.facebook.com/profile.php?id=1"))).toBe("NASA - National");
  expect(toAuthor()).toBe("facebook");
});

test("reads files from the player for other sites", () => {
  expect(readPlayer(String.raw`{"hd_src":null,"sd_src":"https:\/\/cdn\/a.mp4?x=1&y=2","hd_tag":""}`)).toEqual([
    "https://cdn/a.mp4?x=1&y=2",
  ]);
});

test("reads separate tracks, best first", () => {
  const track = (name: string, bitrate: number, codecs: string) =>
    `<Representation bandwidth="${bitrate}" codecs="${codecs}" mimeType="video/mp4" width="1920" height="1080"><BaseURL>https://cdn/${name}</BaseURL></Representation>`;
  const audio = `<Representation bandwidth="9" codecs="mp4a.40.5" mimeType="audio/mp4"><BaseURL>https://cdn/audio</BaseURL></Representation>`;
  const { tracks } = readTracks(track("low", 1, "av01.0.08M") + track("high", 2, "av01.0.08M") + track("odd", 3, "new1") + audio);
  expect(tracks).toEqual(
    ["high", "low"].map((name) => ({
      width: 1920,
      height: 1080,
      codec: "AV1" as const,
      delivery: { type: "merge" as const, video: `https://cdn/${name}`, audio: "https://cdn/audio" },
    })),
  );
});

test("previews a file that plays everywhere", () => {
  const item = toItem({ id: "1", width: 3840, height: 2160 }, [
    { width: 1920, height: 1080, codec: "AV1", delivery: { type: "direct", url: "https://cdn/av1" } },
    { width: 640, height: 360, codec: "H.264", size: 5, delivery: { type: "direct", url: "https://cdn/h264" } },
  ]);
  expect(item).toMatchObject({ width: 3840, preview: "https://cdn/h264" });
  expect(item.options.map(({ label, size }) => [label, size])).toEqual([["1080p AV1", undefined], ["360p", 5]]);
});
