import { expect, test } from "bun:test";
import { allowsProxy, createApp } from "./app";
import { hasYtDlp } from "./yt-dlp";

test.each([
  [{ proxy: false, ytDlp: true }, "YouTube videos don’t work here: they’d have to pass through the server, which is turned off."],
  [{ proxy: true, ytDlp: false }, "YouTube videos don’t work here: this server can’t run yt-dlp."],
])("with %j, turns down YouTube videos", async (options, error) => {
  const response = await createApp(options).request("/api/resolve?url=https://youtu.be/dQw4w9WgXcQ");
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

test.each([
  [{ proxy: false, ytDlp: false }],
  [{ proxy: true, ytDlp: false }],
  [{ proxy: true, ytDlp: true }],
])("with %j, tells what the server can do", async (options) => {
  const response = await createApp(options).request("/api/capabilities");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  // Where yt-dlp may run, it still has to be installed.
  expect(await response.json()).toEqual({ ...options, ytDlp: options.ytDlp && (await hasYtDlp()) });
});

test("allows the proxy unless it's turned off", () => {
  expect([undefined, "", "true"].map((setting) => allowsProxy(setting))).toEqual([true, true, true]);
  expect(["false", "False ", "0"].map((setting) => allowsProxy(setting))).toEqual([false, false, false]);
});
