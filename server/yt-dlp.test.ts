import { expect, test } from "bun:test";
import { hasYtDlp } from "./yt-dlp";

test("notices whether yt-dlp runs", async () => {
  // Any program that knows `--version` can stand in for it.
  expect(await hasYtDlp(process.execPath)).toBe(true);
  expect(await hasYtDlp("/nowhere/yt-dlp")).toBe(false);
  expect(await hasYtDlp("false")).toBe(false);
});
