import { expect, test } from "bun:test";
import { parseStreams, pickSource, toLinkedGif, toPost } from "./bluesky";

const author = { did: "did:plc:me", handle: "me.example" };
const host = "https://pds.example";
const file = (id: string, mimeType: string) => ({ ref: { $link: id }, mimeType, size: 1234 });
const blob = (id: string) => `${host}/xrpc/com.atproto.sync.getBlob?did=did%3Aplc%3Ame&cid=${id}`;
const image = { image: file("IMG", "image/png"), aspectRatio: { width: 4, height: 3 } };

test("saves original images and previews smaller copies", () => {
  const post = { author, record: { text: "Hi", embed: { images: [image] } }, embed: { images: [{ fullsize: "https://cdn/i" }] } };
  expect(toPost("1", post, host, [])).toMatchObject({ platform: "bluesky", author: "me.example", text: "Hi" });
  expect(toPost("1", post, host, []).items).toEqual([
    {
      kind: "image",
      width: 4,
      height: 3,
      preview: "https://cdn/i",
      options: [{ label: "PNG", ext: "png", size: 1234, delivery: { type: "direct", url: blob("IMG") } }],
    },
  ]);
});

test("reads galleries, and media next to a quote", () => {
  expect(toPost("1", { author, record: { embed: { items: [image, image] } } }, host, []).items).toHaveLength(2);
  expect(toPost("1", { author, record: { embed: { media: { images: [image] } } } }, host, []).items).toHaveLength(1);
});

const video = { video: file("VID", "video/mp4"), aspectRatio: { width: 720, height: 1280 } };
const streams = [
  { width: 360, height: 640, url: "https://cdn/360" },
  { width: 720, height: 1280, url: "https://cdn/720" },
];
const labels = (embed: object) => toPost("1", { author, record: { embed } }, host, streams).items[0]?.options.map((o) => o.label);

test("offers the original video, then only smaller copies", () => {
  expect(labels(video)).toEqual(["Original", "360p"]);
  expect(labels({ ...video, aspectRatio: { width: 9, height: 16 } })).toEqual(["Original", "720p", "360p"]);
  expect(labels({ ...video, presentation: "gif" })).toEqual(["GIF", "MP4"]);
});

test("reads the sizes in a playlist", () => {
  const text = `#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=1,CODECS="avc1.4d4015,mp4a.40.2",RESOLUTION=360x640
360p/video.m3u8?session_id=a
`;
  expect(parseStreams(text, "https://v.example/x/playlist.m3u8")).toEqual([
    { width: 360, height: 640, url: "https://v.example/x/360p/video.m3u8?session_id=a" },
  ]);
});

test("finds both files of linked GIFs, and ignores other links", () => {
  const files = (link: string) =>
    toLinkedGif(link)?.options.map(({ delivery }) => delivery.type === "direct" && delivery.url);
  expect(files("https://media.tenor.com/PZYvzAAAAAC/no.gif?hh=3&ww=4")).toEqual([
    "https://media.tenor.com/PZYvzAAAAAC/no.gif",
    "https://media.tenor.com/PZYvzAAAAPo/no.mp4",
  ]);
  expect(files("https://static.klipy.com/ii/a/b/c/gif1.gif?hh=3&ww=4&mp4=vid2")).toEqual([
    "https://static.klipy.com/ii/a/b/c/gif1.gif",
    "https://static.klipy.com/ii/a/b/c/vid2.mp4",
  ]);
  expect(toLinkedGif("https://example.com/a.gif")).toBeNull();
});

test("uses the quoted post when only that has media", () => {
  const quoted = { author: { did: "did:plc:you", handle: "you.example" }, value: { embed: { images: [image] } }, embeds: [{}] };
  const post = { author, record: { text: "Look" } };
  expect(pickSource({ ...post, embed: { record: quoted } }).author.handle).toBe("you.example");
  expect(pickSource({ ...post, embed: { record: { record: quoted } } }).author.handle).toBe("you.example");
  expect(pickSource({ ...post, embed: { record: { ...quoted, value: {} } } }).author.handle).toBe("me.example");
});
