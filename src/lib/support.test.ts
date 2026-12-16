import { expect, test } from "bun:test";
import type { Platform } from "../../shared/types";
import { describeSupport } from "./support";

const ALL = { proxy: true, ytDlp: true };

test.each([
  ["x", ALL, {}],
  ["facebook", ALL, { note: "Videos and reels only" }],
  ["pinterest", ALL, {}],
  ["pinterest", { proxy: false, ytDlp: true }, { note: "Save some manually" }],
  ["youtube-comment", ALL, {}],
  ["youtube-comment", { proxy: false, ytDlp: true }, { note: "Save manually" }],
  ["youtube", ALL, {}],
  ["youtube", { proxy: true, ytDlp: false }, { note: "Needs yt-dlp on the server", isOff: true }],
  ["youtube", { proxy: false, ytDlp: true }, { note: "Turned off on this server", isOff: true }],
  ["youtube", { proxy: false, ytDlp: false }, { note: "Turned off on this server", isOff: true }],
] as const)("describes %s with %j", (platform: Platform, server, support) => {
  expect(describeSupport(platform, server)).toEqual(support);
});

test("assumes everything works until the server says otherwise", () => {
  expect(describeSupport("youtube", null)).toEqual({});
  expect(describeSupport("pinterest", null)).toEqual({});
});
