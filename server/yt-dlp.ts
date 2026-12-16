import { spawn } from "node:child_process";
import { PostError } from "./errors.js";

const COMMAND = process.env.YTDLP_PATH || "yt-dlp";

/** Extra options for the person running the server, e.g. `--cookies-from-browser firefox`. */
const EXTRA_ARGS = process.env.YTDLP_ARGS?.split(/\s+/).filter(Boolean) ?? [];

const BASE_ARGS = [
  "--ignore-config",
  "--no-playlist",
  "--no-warnings",
  // YouTube links have to be unlocked by running some of its JavaScript. Any of these can do it.
  ...["deno", "node", "bun"].flatMap((runtime) => ["--js-runtimes", runtime]),
];

interface RunOptions {
  signal: AbortSignal;
  onLine?: (line: string) => void;
}

/** Runs yt-dlp and returns what it printed. With `onLine`, lines are passed on instead of kept. */
export function runYtDlp(args: string[], { signal, onLine }: RunOptions): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(COMMAND, [...BASE_ARGS, ...EXTRA_ARGS, ...args], {
      stdio: ["ignore", "pipe", "pipe"],
      signal,
    });
    let output = "";
    let errors = "";

    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      output += chunk;
      if (!onLine) return;
      const lines = output.split("\n");
      output = lines.pop() ?? "";
      lines.forEach(onLine);
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => (errors += chunk));

    child.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") return reject(signal.aborted ? signal.reason : error);
      reject(new PostError("YouTube needs yt-dlp installed on the server (see the README)."));
    });
    child.on("close", (code) => {
      if (code === 0) return resolve(output);
      console.error(errors.trim());
      reject(new PostError(explain(errors), 502));
    });
  });
}

let found: Promise<boolean> | undefined;

/** Whether yt-dlp is installed and runs. Only a yes is remembered, so installing it doesn't need a restart. */
export async function hasYtDlp(command?: string): Promise<boolean> {
  if (command) return canRun(command);
  found ??= canRun(COMMAND);
  const result = await found;
  if (!result) found = undefined;
  return result;
}

function canRun(command: string): Promise<boolean> {
  return new Promise((resolve) => {
    // The first run after an update can take several seconds.
    const child = spawn(command, ["--version"], { stdio: "ignore", timeout: 20_000 });
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
  });
}

/** Turns yt-dlp's error output into something useful to the person pasting the link. */
export function explain(errors: string): string {
  if (/not a bot/i.test(errors)) {
    return "YouTube thinks this server is a bot. Try later, or give yt-dlp your cookies (see the README).";
  }
  if (/confirm your age|age.restricted/i.test(errors)) return "This video is age-restricted, so YouTube requires signing in.";
  if (/private video/i.test(errors)) return "This video is private.";
  if (/members.only|join this channel/i.test(errors)) return "This video is only for channel members.";
  if (/ffmpeg/i.test(errors)) return "The server needs ffmpeg to put video and sound together.";
  if (/unavailable|removed|terminated|does not exist/i.test(errors)) return "This video isn’t available.";
  return "Couldn’t get this video. If it keeps happening, yt-dlp on the server may need an update.";
}
