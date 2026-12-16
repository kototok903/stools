import { expect, test } from "bun:test";
import { parsePostUrl } from "./post-url";

test.each([
  ["https://x.com/nasa/status/123?s=20", "x", "https://x.com/i/status/123"],
  ["https://mobile.twitter.com/nasa/status/123/video/1", "x", "https://x.com/i/status/123"],
  ["  x.com/i/status/123 ", "x", "https://x.com/i/status/123"],
  ["https://www.threads.net/@a.b_c/post/DdC-kF_1?xmt=1", "threads", "https://www.threads.com/@a.b_c/post/DdC-kF_1"],
  ["https://www.threads.com/share/D5fb90eNC/", "threads", "https://www.threads.com/share/D5fb90eNC/"],
  ["https://www.instagram.com/reel/Dg8iFVLGEyq/?igsh=a", "instagram", "https://www.instagram.com/p/Dg8iFVLGEyq/"],
  ["https://www.instagram.com/reels/Dg8iFVLGEyq/", "instagram", "https://www.instagram.com/p/Dg8iFVLGEyq/"],
  ["https://instagram.com/a.b_c/p/Dg8-FVLG_yq/?img_index=2", "instagram", "https://www.instagram.com/p/Dg8-FVLG_yq/"],
  ["https://www.instagram.com/share/reel/BAbc_1", "instagram", "https://www.instagram.com/share/reel/BAbc_1/"],
  ["https://www.facebook.com/reel/1167305395752889/?s=1", "facebook", "https://www.facebook.com/watch/?v=1167305395752889"],
  ["https://web.facebook.com/NASA/videos/1167305395752889", "facebook", "https://www.facebook.com/watch/?v=1167305395752889"],
  ["https://www.facebook.com/NASA/videos/a-title-%C3%A4/1167305395752889/", "facebook", "https://www.facebook.com/watch/?v=1167305395752889"],
  ["https://m.facebook.com/watch/?v=1167305395752889&ref=sharing", "facebook", "https://www.facebook.com/watch/?v=1167305395752889"],
  ["https://www.facebook.com/watch/live/?v=1167305395752889", "facebook", "https://www.facebook.com/watch/?v=1167305395752889"],
  ["https://www.facebook.com/share/v/1GdMNgXLSG/?mibextid=a", "facebook", "https://www.facebook.com/share/v/1GdMNgXLSG/"],
  ["https://www.facebook.com/share/1GdMNgXLSG/", "facebook", "https://www.facebook.com/share/1GdMNgXLSG/"],
  ["https://fb.watch/Lij_GiFji7/", "facebook", "https://fb.watch/Lij_GiFji7/"],
  ["https://www.tiktok.com/@a.b_c-d/video/7719206743171009823?_r=1", "tiktok", "https://www.tiktok.com/@/video/7719206743171009823"],
  ["https://www.tiktok.com/@/photo/7634242081786989831", "tiktok", "https://www.tiktok.com/@/video/7634242081786989831"],
  ["https://m.tiktok.com/v/7719206743171009823.html", "tiktok", "https://www.tiktok.com/@/video/7719206743171009823"],
  ["https://vm.tiktok.com/ZGd4LV4Po", "tiktok", "https://vm.tiktok.com/ZGd4LV4Po/"],
  ["https://vt.tiktok.com/ZSCMmqYc9/", "tiktok", "https://vt.tiktok.com/ZSCMmqYc9/"],
  ["https://www.tiktok.com/t/ZTRC5xgJp/", "tiktok", "https://www.tiktok.com/t/ZTRC5xgJp/"],
  ["https://bsky.app/profile/bsky.app/post/3l3vg?x=1", "bluesky", "https://bsky.app/profile/bsky.app/post/3l3vg"],
  ["https://bsky.app/profile/did:plc:a1/post/3l3vg", "bluesky", "https://bsky.app/profile/did:plc:a1/post/3l3vg"],
  ["https://www.pinterest.com/pin/6642810137/", "pinterest", "https://www.pinterest.com/pin/6642810137/"],
  ["https://br.pinterest.com/pin/a-cat-gif--4548636310/?x=1", "pinterest", "https://www.pinterest.com/pin/4548636310/"],
  ["https://www.pinterest.co.uk/pin/4548636310", "pinterest", "https://www.pinterest.com/pin/4548636310/"],
  ["https://pin.it/2kZ0vQx", "pinterest", "https://pin.it/2kZ0vQx"],
  ["https://youtu.be/dQw4w9WgXcQ?t=3", "youtube", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
  ["https://www.youtube.com/shorts/dQw4w9WgXcQ", "youtube", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
  [
    "https://youtube.com/shorts/Gb0QHuklouA?lc=UgwpinEvAjA6pHH02ON4AaABAg",
    "youtube-comment",
    "https://www.youtube.com/watch?v=Gb0QHuklouA&lc=UgwpinEvAjA6pHH02ON4AaABAg",
  ],
])("recognizes %s", (input, platform, url) => {
  expect(parsePostUrl(input)).toMatchObject({ platform, url });
});

test.each([
  "",
  "hello",
  "https://x.com/nasa",
  "https://www.threads.com/@zuck",
  "https://example.com/nasa/status/123",
  "https://x.com.evil.com/nasa/status/123",
  "https://evil.com/?u=https://x.com/nasa/status/123",
  "ftp://x.com/nasa/status/123",
  "https://www.instagram.com/nasa/",
  "https://www.instagram.com/stories/nasa/123/",
  "https://www.instagram.com/reels/audio/123/",
  "https://www.facebook.com/NASA",
  "https://www.facebook.com/NASA/videos/",
  "https://www.facebook.com/NASA/posts/1710900097327231",
  "https://www.facebook.com/watch/",
  "https://www.facebook.com/watch/?v=me",
  "https://www.tiktok.com/@nasa",
  "https://www.tiktok.com/@nasa/live",
  "https://www.tiktok.com/tag/cats",
  "https://bsky.app/profile/bsky.app",
  "https://www.pinterest.com/nasa/board/",
  "https://pinterest.evil.com/pin/123/",
  "https://www.youtube.com/@nasa",
  "https://www.youtube.com/watch?v=--exec",
])("rejects %p", (input) => {
  expect(parsePostUrl(input)).toBeNull();
});

test("recognizes links to YouTube comments and replies", () => {
  const parse = (lc: string) => parsePostUrl(`https://www.youtube.com/watch?v=Gb0QHuklouA&lc=${lc}`);
  for (const id of ["UgwpinEvAjA6pHH02ON4AaABAg", "UgwpinEvAjA6pHH02ON4AaABAg.AdU-eah953RAdVC-PdBQAr"]) {
    expect(parse(id)).toMatchObject({ platform: "youtube-comment", id });
  }
  expect(parse("")).toMatchObject({ platform: "youtube", id: "Gb0QHuklouA" });
});
