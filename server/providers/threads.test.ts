import { expect, test } from "bun:test";
import { findPost, toPost } from "./threads";

const manifest = `<MPD><Period><AdaptationSet>
  <Representation id="1" mimeType="video/mp4" FBContentLength="4000" width="1280" height="720"><BaseURL>https://cdn/hd.mp4?a=1&amp;b=2</BaseURL></Representation>
  <Representation id="2" mimeType="video/mp4" FBContentLength="1000" width="640" height="360"><BaseURL>https://cdn/sd.mp4?a=1&amp;b=2</BaseURL></Representation>
</AdaptationSet><AdaptationSet>
  <Representation id="3" mimeType="audio/mp4" FBContentLength="500"><BaseURL>https://cdn/audio.mp4</BaseURL></Representation>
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
  const { items, title, author } = toPost("VIDEO", video);
  expect({ title, author }).toEqual({ title: "Hello world", author: "muse" });
  expect(items[0]?.options).toEqual([
    { label: "720p", ext: "mp4", delivery: { type: "direct", url: "https://cdn/full.mp4" } },
    {
      label: "360p",
      ext: "mp4",
      size: 1500,
      delivery: { type: "merge", video: "https://cdn/sd.mp4?a=1&b=2", audio: "https://cdn/audio.mp4" },
    },
  ]);
});

test("handles videos without a manifest", () => {
  const [item] = toPost("VIDEO", { ...video, video_dash_manifest: null }).items;
  expect(item?.options.map((option) => option.label)).toEqual(["720p"]);
});

test("keeps only the videos of a mixed carousel", () => {
  const image = { image_versions2: { candidates: [{ url: "https://cdn/a.jpg" }] } };
  expect(toPost("C", { carousel_media: [image, video, video] }).items).toHaveLength(2);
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
  expect(findPost(html, "VIDEO")?.user?.username).toBe("muse");
  expect(findPost(html, "MISSING")).toBeNull();
});
