import { expect, test } from "bun:test";
import { parseStreams } from "./hls";

test("reads the sizes in a playlist", () => {
  const text = `#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=1,CODECS="avc1.4d4015,mp4a.40.2",RESOLUTION=360x640
360p/video.m3u8?session_id=a
`;
  expect(parseStreams(text, "https://v.example/x/playlist.m3u8")).toEqual([
    { width: 360, height: 640, url: "https://v.example/x/360p/video.m3u8?session_id=a" },
  ]);
});
