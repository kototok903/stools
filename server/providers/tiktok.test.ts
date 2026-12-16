import { expect, test } from "bun:test";
import { readPage, toFiles, toImages, toSound, toText, toVideo } from "./tiktok";

const file = (codec: string, width: number, height: number, bitrate: number) => ({
  CodecType: codec,
  Bitrate: bitrate,
  PlayAddr: {
    Width: width,
    Height: height,
    DataSize: String(bitrate * 10),
    UrlList: ["https://v16-webapp-prime.us.tiktok.com/a", `https://www.tiktok.com/aweme/v1/play/?${codec}-${width}-${bitrate}`],
  },
});

const labels = (files: ReturnType<typeof file>[]) =>
  toVideo(toFiles(files)).options.map(({ label, size }) => [label, size]);

test("offers HEVC only for sizes that H.264 doesn't reach", () => {
  const files = [
    file("h264", 576, 1024, 50),
    file("h264", 576, 1024, 90),
    file("h265_hvc1", 1080, 1920, 80),
    file("h265_hvc1", 720, 1280, 60),
    file("h265_hvc1", 576, 1024, 40),
    file("h266", 2160, 3840, 99),
  ];
  expect(labels(files)).toEqual([["1080p HEVC", 800], ["720p HEVC", 600], ["576p", 900]]);
  expect(toVideo(toFiles(files)).preview).toBe("https://www.tiktok.com/aweme/v1/play/?h264-576-90");
  // Nearly the same size.
  expect(labels([file("h264", 540, 960, 50), file("h265_hvc1", 576, 1024, 40)])).toEqual([["540p", 500]]);
  expect(labels([file("h265_hvc1", 576, 1024, 40)])).toEqual([["576p HEVC", 400]]);
});

test("reads every photo", () => {
  const image = (name: string) => ({ imageURL: { urlList: [`https://cdn/${name}.jpeg`, "https://cdn/b"] }, imageWidth: 3, imageHeight: 4 });
  expect(toImages({ imagePost: { images: [image("one"), image("two")] } })).toMatchObject([
    { kind: "image", width: 3, height: 4, options: [{ delivery: { type: "direct", url: "https://cdn/one.jpeg" } }] },
    { preview: "https://cdn/two.jpeg" },
  ]);
});

test("keeps the text's lines", () => {
  const contents = [{ desc: "One" }, { desc: "" }, { desc: "Two " }];
  expect(toText({ desc: "One Two", contents })).toBe("One\n\nTwo");
  expect(toText({ desc: "One Two", imagePost: { title: "Title" } })).toBe("Title\n\nOne Two");
});

test("tells missing posts apart from pages it can't read", () => {
  const page = (details: object) =>
    `<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify({
      __DEFAULT_SCOPE__: { "webapp.video-detail": details },
    })}</script>`;
  expect(readPage(page({ statusCode: 0, itemInfo: { itemStruct: { desc: "Hi" } } }))).toEqual({ desc: "Hi" });
  expect(() => readPage(page({ statusCode: 10222 }))).toThrow("private");
  expect(() => readPage("<html>")).toThrow("without a post");
});

test("reads the sound of photo posts", () => {
  const music = { title: "ROCKSTAR", authorName: "DaBaby, Roddy Ricch", playUrl: "https://cdn/sound", coverLarge: "https://cdn/cover" };
  expect(toSound({ music })).toEqual({
    kind: "audio",
    width: 1,
    height: 1,
    poster: "https://cdn/cover",
    preview: "https://cdn/sound",
    tags: { title: "ROCKSTAR", artist: "DaBaby, Roddy Ricch" },
    options: [],
  });
  // Sounds that were taken down are still listed, but empty.
  expect(toSound({ music: { title: "", authorName: "", playUrl: "" } })).toBeNull();
  expect(toSound({})).toBeNull();
});
