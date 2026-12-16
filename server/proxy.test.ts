import { afterEach, expect, spyOn, test } from "bun:test";
import { PostError } from "./errors";
import { openMedia } from "./proxy";

const browser = (init?: RequestInit) => new Request("http://localhost/", init);

function answerWith(response: Response) {
  return spyOn(globalThis, "fetch").mockImplementation((async () => response) as unknown as typeof fetch);
}

afterEach(() => spyOn(globalThis, "fetch").mockRestore());

test.each([
  "example.com/a.mp4",
  "localhost:3000/a",
  "v1.pinimg.com@example.com/a",
  "v1.pinimg.com.example.com/a",
  "notfbcdn.net/a",
  "a.fbcdn.net.example.com/a",
  "a.fbcdn.net:8080/a",
])("refuses %s", async (path) => {
  const fetch = answerWith(new Response("file"));
  expect(await openMedia(path, browser())).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

test.each([
  "v1.pinimg.com/a.mp4",
  "video.twimg.com/a.mp4",
  "pbs.twimg.com/a.jpg",
  "scontent-dfw5-1.cdninstagram.com/a.mp4",
  "scontent.xx.fbcdn.net/a.mp4",
  "v16m-default.tiktokcdn-us.com/a.mp4",
])("passes along %s", async (path) => {
  answerWith(new Response("file"));
  expect(await (await openMedia(path, browser()))!.text()).toBe("file");
});

test("passes along the part of a file that a video player asks for", async () => {
  const headers = { "Content-Range": "bytes 5-8/100", "Accept-Ranges": "bytes" };
  const fetch = answerWith(new Response("part", { status: 206, headers }));

  const media = await openMedia("video.twimg.com/a.mp4", browser({ headers: { Range: "bytes=5-8" } }));

  expect(new Headers(fetch.mock.calls[0]![1]!.headers).get("range")).toBe("bytes=5-8");
  expect(media!.status).toBe(206);
  expect(media!.headers.get("content-range")).toBe("bytes 5-8/100");
  expect(media!.headers.get("accept-ranges")).toBe("bytes");
});

test("tells a refused file apart from a site that isn't allowed", async () => {
  answerWith(new Response("expired", { status: 403 }));
  const error = await openMedia("scontent.xx.fbcdn.net/a.mp4", browser()).catch((reason) => reason);
  expect(error).toBeInstanceOf(PostError);
  expect(error.status).toBe(502);
});
