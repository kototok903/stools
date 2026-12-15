import { expect, test } from "bun:test";
import { toPost } from "./x";

const video = {
  type: "video",
  media_url_https: "https://pbs.twimg.com/a.jpg",
  original_info: { width: 1280, height: 720 },
  video_info: {
    variants: [
      { content_type: "application/x-mpegURL", url: "https://video.twimg.com/a/pl/a.m3u8" },
      { content_type: "video/mp4", bitrate: 320000, url: "https://video.twimg.com/a/vid/320x180/a.mp4" },
      { content_type: "video/mp4", bitrate: 2176000, url: "https://video.twimg.com/a/vid/avc1/1280x720/a.mp4?tag=1" },
    ],
  },
};

const gif = {
  type: "animated_gif",
  original_info: { width: 220, height: 220 },
  video_info: { variants: [{ content_type: "video/mp4", bitrate: 0, url: "https://video.twimg.com/tweet_video/a.mp4" }] },
};

const photo = {
  type: "photo",
  media_url_https: "https://pbs.twimg.com/media/a.png",
  original_info: { width: 10, height: 10 },
};

test("lists video qualities from best to worst, without playlists", () => {
  const [item] = toPost("1", { mediaDetails: [video] }).items;
  expect(item?.options.map((option) => option.label)).toEqual(["720p", "180p"]);
});

test("offers GIFs as a converted GIF and as the original MP4", () => {
  const [item] = toPost("1", { mediaDetails: [gif] }).items;
  expect(item?.kind).toBe("gif");
  expect(item?.options.map((option) => [option.ext, option.delivery.type])).toEqual([
    ["gif", "gif"],
    ["mp4", "direct"],
  ]);
});

test("keeps the order of mixed posts", () => {
  expect(toPost("1", { mediaDetails: [photo, video, gif] }).items.map((item) => item.kind)).toEqual([
    "image",
    "video",
    "gif",
  ]);
});

test("offers the original image in its own format", () => {
  const [item] = toPost("1", { mediaDetails: [photo] }).items;
  expect(item?.options).toEqual([
    { label: "PNG", ext: "png", delivery: { type: "direct", url: "https://pbs.twimg.com/media/a.png?name=orig" } },
  ]);
});

test("keeps the post itself when neither it nor the quoted post has media", () => {
  const quoted_tweet = { user: { screen_name: "quoted" }, text: "theirs" };
  expect(toPost("1", { user: { screen_name: "own" }, text: "mine", quoted_tweet })).toMatchObject({
    author: "own",
    text: "mine",
    items: [],
  });
});

test("uses the quoted post only when the post has no media itself", () => {
  const quoted_tweet = { user: { screen_name: "quoted" }, mediaDetails: [video] };
  expect(toPost("1", { user: { screen_name: "own" }, quoted_tweet }).author).toBe("quoted");
  expect(toPost("1", { user: { screen_name: "own" }, quoted_tweet, mediaDetails: [gif] }).author).toBe("own");
});

test("cleans up the post text", () => {
  const entities = { urls: [{ url: "https://t.co/link", display_url: "nasa.gov" }] };
  const text = "Cats &amp; dogs\n\n\n  https://t.co/link https://t.co/media";
  expect(toPost("1", { text, entities }).text).toBe("Cats & dogs\n\nnasa.gov");
});
