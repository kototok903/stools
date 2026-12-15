import { expect, test } from "bun:test";
import { parsePostUrl } from "./post-url";

test.each([
  ["https://x.com/nasa/status/123?s=20", "x", "https://x.com/i/status/123"],
  ["https://mobile.twitter.com/nasa/status/123/video/1", "x", "https://x.com/i/status/123"],
  ["  x.com/i/status/123 ", "x", "https://x.com/i/status/123"],
  ["https://www.threads.net/@a.b_c/post/DdC-kF_1?xmt=1", "threads", "https://www.threads.com/@a.b_c/post/DdC-kF_1"],
  ["https://www.threads.com/share/D5fb90eNC/", "threads", "https://www.threads.com/share/D5fb90eNC/"],
  ["https://youtu.be/dQw4w9WgXcQ?t=3", "youtube", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
  ["https://www.youtube.com/shorts/dQw4w9WgXcQ", "youtube", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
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
  "https://www.youtube.com/@nasa",
  "https://www.youtube.com/watch?v=--exec",
])("rejects %p", (input) => {
  expect(parsePostUrl(input)).toBeNull();
});
