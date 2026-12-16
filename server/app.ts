import { Hono } from "hono";
import { PLATFORMS, type Need } from "../shared/platforms.js";
import { NOT_A_POST, parsePostUrl } from "../shared/post-url.js";
import type { ApiError, Post } from "../shared/types.js";
import { PostError } from "./errors.js";
import { openFile, prepareVideo } from "./prepare.js";
import { providers } from "./providers/index.js";
import { openMedia } from "./proxy.js";

interface Options {
  /** Whether this server can run yt-dlp and keep files between requests. */
  ytDlp: boolean;
  /** Whether files may pass through this server. Set by `ALLOW_PROXY`. */
  proxy?: boolean;
}

const MISSING: Record<Need, string> = {
  proxy: "the files would have to pass through the server, which is turned off.",
  "yt-dlp": "this server can’t run yt-dlp.",
};

/** The whole API. `api/index.ts` runs it on Vercel, `server/serve.ts` elsewhere. */
export function createApp({ ytDlp, proxy = allowsProxy(process.env.ALLOW_PROXY) }: Options): Hono {
  const offers: Record<Need, boolean> = { proxy, "yt-dlp": ytDlp };
  const app = new Hono().basePath("/api");

  app.get("/resolve", async (c) => {
    const post = parsePostUrl(c.req.query("url") ?? "");
    if (!post) throw new PostError(NOT_A_POST, 400);

    const { name, needs = [] } = PLATFORMS[post.platform];
    const missing = needs.find((need) => !offers[need]);
    if (missing) throw new PostError(`${name} links don’t work here: ${MISSING[missing]}`);

    const result = await providers[post.platform](post);

    // Media links stay valid for days, so a short shared cache is safe.
    c.header("Cache-Control", "public, max-age=60, s-maxage=300");
    return c.json<Post>(result);
  });

  if (proxy) addProxyRoute(app);
  if (proxy && ytDlp) addPrepareRoutes(app);

  app.notFound((c) => c.json<ApiError>({ error: "Not found." }, 404));

  app.onError((error, c) => {
    c.header("Cache-Control", "no-store");
    if (error instanceof PostError) return c.json<ApiError>({ error: error.message }, error.status);
    console.error(error);
    const message =
      error.name === "TimeoutError"
        ? "The site took too long to answer. Try again."
        : "Couldn’t read this post. Try again in a moment.";
    return c.json<ApiError>({ error: message }, 502);
  });

  return app;
}

/** On unless it's explicitly turned off. */
export function allowsProxy(setting = ""): boolean {
  return !/^(false|0|no|off)$/i.test(setting.trim());
}

/** Passes along files from sites that don't let the browser save them itself. */
function addProxyRoute(app: Hono) {
  app.get("/media/*", async (c) => {
    const { pathname, search } = new URL(c.req.url);
    const media = await openMedia(pathname.replace("/api/media/", "") + search, c.req.raw.signal);
    if (!media) throw new PostError("This file isn’t available.", 404);
    return media;
  });
}

/** Makes files on the server, for media the browser can't download itself. */
function addPrepareRoutes(app: Hono) {
  app.post("/prepare", (c) => {
    const { id = "", format = "" } = c.req.query();
    if (!/^[\w-]{11}$/.test(id) || !/^[\w-]+(\+[\w-]+)?$/.test(format)) throw new PostError("Not a valid request.", 400);
    return c.body(prepareVideo(id, format), 200, {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-store",
    });
  });

  app.get("/files/:job", async (c) => {
    const file = await openFile(c.req.param("job"));
    if (!file) throw new PostError("This file is no longer here. Save it again.", 404);
    return new Response(file.body, {
      headers: {
        "Content-Type": "video/mp4",
        "Content-Length": String(file.size),
        "Content-Disposition": "attachment",
        "Cache-Control": "no-store",
      },
    });
  });
}
