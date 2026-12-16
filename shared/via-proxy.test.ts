import { expect, test } from "bun:test";
import { viaProxy } from "./via-proxy";

test("keeps the path, so links inside playlists still work", () => {
  expect(viaProxy("https://v1.pinimg.com/videos/a/b.m3u8")).toBe("/api/media/v1.pinimg.com/videos/a/b.m3u8");
});

test("keeps the signature that some links need", () => {
  expect(viaProxy("https://i.ytimg.com/c_exp/a/b.webp?sqp=CK==&rs=A-b")).toBe("/api/media/i.ytimg.com/c_exp/a/b.webp?sqp=CK==&rs=A-b");
});
