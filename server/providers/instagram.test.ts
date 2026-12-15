import { expect, test } from "bun:test";
import { toPost } from "./instagram";

const track = (id: string, width: number, height: number, size: number) =>
  `<Representation id="${id}" mimeType="video/mp4" FBContentLength="${size}" width="${width}" height="${height}"><BaseURL>https://cdn/${id}.mp4</BaseURL></Representation>`;

const details = (tag: string) => encodeURIComponent(btoa(JSON.stringify({ vencode_tag: tag })));

test("labels a ready-made file by its real size when better tracks exist", () => {
  const url = `https://cdn/ready.mp4?efg=${details("xpv_progressive.INSTAGRAM.CLIPS.C3.480.dash_baseline_2_v1")}`;
  const post = toPost("REEL", {
    user: { username: "instagram" },
    original_width: 720,
    original_height: 1280,
    video_versions: [{ url }],
    video_dash_manifest: [
      track("low", 720, 1280, 100),
      track("best", 720, 1280, 900),
      track("small", 472, 840, 50),
      track("tiny", 360, 640, 20),
    ].join(""),
  });
  expect(post.items[0]?.options).toEqual([
    { label: "720p", ext: "mp4", size: 900, delivery: { type: "merge", video: "https://cdn/best.mp4" } },
    { label: "480p", ext: "mp4", delivery: { type: "direct", url } },
    { label: "360p", ext: "mp4", size: 20, delivery: { type: "merge", video: "https://cdn/tiny.mp4" } },
  ]);
});

test("reads photos that come without sizes", () => {
  const photo = {
    original_width: 1079,
    original_height: 1429,
    image_versions2: { candidates: [{ url: "https://cdn/a.jpg?x=1", width: null, height: null }] },
  };
  expect(toPost("PHOTO", { carousel_media: [photo, photo] }).items).toHaveLength(2);
  expect(toPost("PHOTO", photo).items[0]).toMatchObject({ kind: "image", width: 1079, height: 1429 });
});
