import { expect, test } from "bun:test";
import { type Codec, pickVersions, versionLabel } from "./versions";

const labels = (...versions: [number, Codec][]) =>
  pickVersions(versions.map(([side, codec]) => ({ width: side, height: side * 2, codec }))).map(versionLabel);

test("uses other codecs only for sizes that H.264 doesn't reach", () => {
  expect(labels([1440, "AV1"], [1080, "HEVC"], [720, "VP9"], [360, "VP9"], [360, "H.264"], [720, "H.264"])).toEqual([
    "1440p AV1",
    "1080p HEVC",
    "720p",
    "360p",
  ]);
  expect(labels([576, "AV1"], [540, "H.264"])).toEqual(["540p"]);
  expect(labels([576, "AV1"])).toEqual(["576p AV1"]);
  expect(labels()).toEqual([]);
});

test("keeps the first version of each size", () => {
  const size = { width: 720, height: 1280, codec: "H.264" as const };
  expect(pickVersions([{ ...size, name: "first" }, { ...size, name: "second" }])).toEqual([{ ...size, name: "first" }]);
});
