import { expect, test } from "bun:test";
import { findCodec } from "./mp4";

const stsd = (codec: string) => `\0\0\0\x80stsd${"\0".repeat(8)}\0\0\0\x70${codec}`;
const start = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;

test("finds the video's codec, even after the sound's", () => {
  expect(findCodec(start(`ftyp${stsd("mp4a")}trak${stsd("av01")}`))).toBe("AV1");
  expect(findCodec(start(stsd("avc1")))).toBe("H.264");
  expect(findCodec(start(stsd("mp4a")))).toBeUndefined();
  expect(findCodec(start("stsd"))).toBeUndefined();
});
