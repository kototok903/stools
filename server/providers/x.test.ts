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

const photo = { type: "photo", original_info: { width: 10, height: 10 } };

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

test("skips photos in mixed posts", () => {
  expect(toPost("1", { mediaDetails: [photo, video, gif] }).items.map((item) => item.kind)).toEqual(["video", "gif"]);
});

test("uses the quoted post only when the post has no media itself", () => {
  const quoted_tweet = { user: { screen_name: "quoted" }, mediaDetails: [video] };
  expect(toPost("1", { user: { screen_name: "own" }, quoted_tweet }).author).toBe("quoted");
  expect(toPost("1", { user: { screen_name: "own" }, quoted_tweet, mediaDetails: [gif] }).author).toBe("own");
});

test("cleans up the post text", () => {
  expect(toPost("1", { text: "Cats &amp; dogs\n\n https://t.co/abc123" }).title).toBe("Cats & dogs");
});
