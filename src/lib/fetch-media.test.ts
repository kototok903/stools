import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { BlockedError, fetchMedia } from "./fetch-media";

const FILE = "https://video.twimg.com/a.mp4";
const PROXIED = "/api/media/video.twimg.com/a.mp4";

let answers: Record<string, Response>;
let asked: string[];

/** Anything without an answer fails the way blocked files and lost connections do. */
beforeEach(() => {
  answers = {};
  asked = [];
  Object.assign(globalThis, { location: new URL("https://stools.test/") });
  spyOn(globalThis, "fetch").mockImplementation((async (url: string) => {
    asked.push(url);
    const answer = answers[url];
    if (!answer) throw new TypeError("Failed to fetch");
    return answer;
  }) as unknown as typeof fetch);
});

afterEach(() => {
  spyOn(globalThis, "fetch").mockRestore();
  Reflect.deleteProperty(globalThis, "location");
});

const failure = (url: string, init?: RequestInit) => fetchMedia(url, init).then(() => null, (reason: Error) => reason);

test("leaves our server out of it when the file loads", async () => {
  answers[FILE] = new Response("file");
  expect(await (await fetchMedia(FILE)).text()).toBe("file");
  expect(asked).toEqual([FILE]);
});

test("leaves our server out of it when the site refuses", async () => {
  answers[FILE] = new Response("", { status: 403 });
  expect((await fetchMedia(FILE)).status).toBe(403);
  expect(asked).toEqual([FILE]);
});

test("gets a blocked file through our server", async () => {
  answers[PROXIED] = new Response("file");
  expect(await (await fetchMedia(FILE)).text()).toBe("file");
});

test("says the file may be blocked when our server can't get it either", async () => {
  answers[PROXIED] = new Response("", { status: 404 });
  const error = await failure(FILE);
  expect(error).toBeInstanceOf(BlockedError);
  expect((error as BlockedError).url).toBe(FILE);
});

test("doesn't blame the browser for links that expired", async () => {
  answers[PROXIED] = new Response("", { status: 502 });
  expect((await fetchMedia(FILE)).status).toBe(502);
});

test("blames the connection when our server doesn't answer", async () => {
  const error = await failure(FILE);
  expect(error).not.toBeInstanceOf(BlockedError);
  expect(error!.message).toContain("Check your connection");
});

test.each([PROXIED, `https://stools.test${PROXIED}`])("asks only once for files that are already ours: %s", async (url) => {
  expect((await failure(url))!.message).toContain("Check your connection");
  expect(asked).toEqual([url]);
});

test("doesn't try again after Cancel", async () => {
  await failure(FILE, { signal: AbortSignal.abort() });
  expect(asked).toEqual([FILE]);
});
