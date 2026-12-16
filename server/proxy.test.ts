import { expect, test } from "bun:test";
import { openMedia, viaProxy } from "./proxy";

test("keeps the path, so links inside playlists still work", () => {
  expect(viaProxy("https://v1.pinimg.com/videos/a/b.m3u8")).toBe("/api/media/v1.pinimg.com/videos/a/b.m3u8");
});

test("keeps the signature that some links need", () => {
  expect(viaProxy("https://i.ytimg.com/c_exp/a/b.webp?sqp=CK==&rs=A-b")).toBe("/api/media/i.ytimg.com/c_exp/a/b.webp?sqp=CK==&rs=A-b");
});

test.each(["example.com/a.mp4", "localhost:3000/a", "v1.pinimg.com@example.com/a", "v1.pinimg.com.example.com/a"])(
  "refuses %s",
  async (path) => {
    expect(await openMedia(path, AbortSignal.timeout(1000))).toBeNull();
  },
);
