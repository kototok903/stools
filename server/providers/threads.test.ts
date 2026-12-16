import { expect, test } from "bun:test";
import { findPost } from "./meta";
import { toPost } from "./threads";

const manifest = `<MPD><Period><AdaptationSet>
  <Representation id="1" mimeType="video/mp4" FBContentLength="4000" width="1280" height="720"><BaseURL>https://cdn/hd.mp4?a=1&amp;b=2</BaseURL></Representation>
  <Representation id="2" mimeType="video/mp4" FBContentLength="1000" width="640" height="360"><BaseURL>https://cdn/sd.mp4?a=1&amp;b=2</BaseURL></Representation>
</AdaptationSet><AdaptationSet>
  <Representation id="3" mimeType="audio/mp4" bandwidth="75039" FBContentLength="500"><BaseURL>https://cdn/audio.mp4</BaseURL></Representation>
</AdaptationSet></Period></MPD>`;

const video = {
  code: "VIDEO",
  user: { username: "muse" },
  caption: { text: "Hello\nworld" },
  original_width: 1280,
  original_height: 720,
  video_versions: [{ url: "https://cdn/full.mp4" }, { url: "https://cdn/full.mp4" }],
  video_dash_manifest: manifest,
};

const page = (...blocks: unknown[]) =>
  blocks.map((block) => `<script type="application/json" data-sjs>${JSON.stringify(block)}</script>`).join("\n");

test("offers the ready-made file first, then smaller sizes that need merging", () => {
  const { items, text, author } = toPost("VIDEO", video);
  expect({ text, author }).toEqual({ text: "Hello\nworld", author: "muse" });
  expect(items[0]?.options).toEqual([
    { label: "720p", ext: "mp4", delivery: { type: "direct", url: "https://cdn/full.mp4" } },
    {
      label: "360p",
      ext: "mp4",
      size: 1500,
      delivery: { type: "merge", video: "https://cdn/sd.mp4?a=1&b=2", audio: "https://cdn/audio.mp4" },
    },
    {
      label: "Audio",
      ext: "m4a",
      size: 500,
      kbps: 75,
      delivery: { type: "audio", source: { type: "direct", url: "https://cdn/audio.mp4" } },
    },
  ]);
});

test("handles videos without a manifest", () => {
  const [item] = toPost("VIDEO", { ...video, video_dash_manifest: null }).items;
  expect(item?.options.map((option) => option.label)).toEqual(["720p"]);
});

test("keeps the order of a mixed carousel", () => {
  const image = { image_versions2: { candidates: [{ url: "https://cdn/a.jpg" }] } };
  expect(toPost("C", { carousel_media: [image, video] }).items.map((item) => item.kind)).toEqual(["image", "video"]);
});

test("saves the original image and previews a smaller uncropped copy", () => {
  const candidates = [
    { url: "https://cdn/full.webp?stp=dst-jpg_e35", width: 2160, height: 2700 },
    { url: "https://cdn/1080.jpg", width: 1080, height: 1350 },
    { url: "https://cdn/240.jpg", width: 240, height: 300 },
    { url: "https://cdn/square.jpg", width: 1080, height: 1080 },
  ];
  const [item] = toPost("I", { image_versions2: { candidates } }).items;
  expect(item?.preview).toBe("https://cdn/1080.jpg");
  expect(item?.options).toEqual([
    { label: "JPG", ext: "jpg", delivery: { type: "direct", url: "https://cdn/full.webp?stp=dst-jpg_e35" } },
  ]);
});

test("links the original GIPHY file instead of the small copy", () => {
  const url = "https://media0.giphy.com/media/v1.abc/ID/200.gif";
  const [item] = toPost("G", { giphy_media_info: { images: { fixed_height: { url, width: 204, height: 200 } } } }).items;
  expect(item?.options[0]?.delivery).toEqual({
    type: "direct",
    url: "https://media0.giphy.com/media/v1.abc/ID/giphy.gif",
  });
});

test("finds the post among replies and empty references to it", () => {
  const html = page(
    { a: { code: "VIDEO" } },
    { feed: [{ post: { code: "OTHER", caption: { text: "VIDEO" } } }, { post: video }] },
  );
  expect(findPost(html, "VIDEO", toPost)?.author).toBe("muse");
  expect(findPost(html, "MISSING", toPost)).toBeNull();
});
