import { expect, test } from "bun:test";
import { allowsProxy, createApp } from "./app";

const PINTEREST = "https://www.pinterest.com/pin/123/";
const YOUTUBE = "https://youtu.be/dQw4w9WgXcQ";
const COMMENT = `${YOUTUBE}?lc=UgwpinEvAjA6pHH02ON4AaABAg`;
const NO_PROXY = "the files would have to pass through the server, which is turned off.";

test.each([
  [{ proxy: false, ytDlp: false }, PINTEREST, `Pinterest links don’t work here: ${NO_PROXY}`],
  [{ proxy: false, ytDlp: true }, YOUTUBE, `YouTube links don’t work here: ${NO_PROXY}`],
  [{ proxy: false, ytDlp: true }, COMMENT, `YouTube comment links don’t work here: ${NO_PROXY}`],
  [{ proxy: true, ytDlp: false }, YOUTUBE, "YouTube links don’t work here: this server can’t run yt-dlp."],
])("with %j, turns down %s", async (options, url, error) => {
  const response = await createApp(options).request(`/api/resolve?url=${encodeURIComponent(url)}`);
  expect(response.status).toBe(422);
  expect(await response.json()).toEqual({ error });
});

test.each([
  [{ proxy: false, ytDlp: true }, false, false],
  [{ proxy: true, ytDlp: false }, true, false],
  [{ proxy: true, ytDlp: true }, true, true],
])("with %j, has the proxy route: %p, and the prepare route: %p", async (options, media, prepare) => {
  const app = createApp(options);
  const exists = async (path: string, method: string) =>
    ((await (await app.request(path, { method })).json()) as { error: string }).error !== "Not found.";
  expect(await exists("/api/media/example.com/a", "GET")).toBe(media);
  expect(await exists("/api/prepare", "POST")).toBe(prepare);
});

test("allows the proxy unless it's turned off", () => {
  expect([undefined, "", "true"].map((setting) => allowsProxy(setting))).toEqual([true, true, true]);
  expect(["false", "False ", "0"].map((setting) => allowsProxy(setting))).toEqual([false, false, false]);
});
