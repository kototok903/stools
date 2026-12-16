import { expect, test } from "bun:test";
import { mp4Links, toOptions, toParts } from "./pinterest";

const image = (name: string) => ({ "736x": { url: `https://i.pinimg.com/736x/aa/bb/cc/${name}.jpg`, width: 736, height: 900 } });
const original = { url: "https://i.pinimg.com/originals/aa/bb/cc/one.png", width: 1000, height: 1200 };
const video = { video_list: { V_720P: { url: "https://v1.pinimg.com/videos/mc/720p/a.mp4" } } };

test("uses the pin's own original when a newer pin has a single picture", () => {
  const pin = {
    images: { ...image("one"), orig: original },
    story_pin_data: { pages: [{ blocks: [{ image: { images: image("one") } }, {}] }] },
  };
  expect(toParts(pin)).toEqual([{ image: original, preview: image("one")["736x"] }]);
});

test("finds every page and slide", () => {
  const pages = [{ blocks: [{ image: { images: image("one") } }] }, { blocks: [{ video }] }];
  expect(toParts({ story_pin_data: { pages } }).map((part) => Object.keys(part)[0])).toEqual(["image", "video"]);
  const carousel_slots = [{ images: image("one") }, { images: image("two") }];
  expect(toParts({ carousel_data: { carousel_slots } })).toMatchObject([
    { image: { url: "https://i.pinimg.com/originals/aa/bb/cc/one.jpg" } },
    { image: { url: "https://i.pinimg.com/originals/aa/bb/cc/two.jpg" } },
  ]);
  expect(toParts({})).toEqual([]);
});

test("knows where the MP4 files of newer videos are", () => {
  const name = "37/f5/18/37f518028d3c344c581ba9f3072246dd";
  const links = mp4Links([`https://v1.pinimg.com/videos/iht/hls/${name}.m3u8`]);
  expect(links).toContain(`https://v1.pinimg.com/videos/iht/expMp4/${name}_720w.mp4`);
  expect(mp4Links(["https://v1.pinimg.com/videos/mc/expMp4/a_t1.mp4", "https://v1.pinimg.com/videos/mc/720p/a.mp4"])).toEqual([
    "https://v1.pinimg.com/videos/mc/720p/a.mp4",
  ]);
});

test("sorts qualities and prefers ready-made files", () => {
  const file = { url: "https://v1.pinimg.com/a.mp4", width: 720, height: 720, size: 5 };
  const streams = [1080, 720, 640, 360].map((side) => ({ width: side, height: side, url: `https://v1.pinimg.com/${side}.m3u8` }));
  expect(toOptions([file], streams, true).map(({ label, delivery }) => [label, delivery.type])).toEqual([
    ["1080p", "stream"],
    ["720p", "direct"],
    ["360p", "stream"],
  ]);
  // Without the proxy, only ready-made files are left.
  expect(toOptions([file], streams, false)).toEqual([
    { label: "720p", ext: "mp4", size: 5, delivery: { type: "open", url: file.url } },
  ]);
});
