import { Hono } from "hono";
import { parsePostUrl, PLATFORM_NAMES } from "../shared/post-url.js";
import type { ApiError, Post } from "../shared/types.js";
import { PostError } from "./errors.js";
import { providers } from "./providers/index.js";

/** The whole API. `api/index.ts` runs it on Vercel, `server/serve.ts` when self-hosted. */
export const app = new Hono().basePath("/api");

app.get("/resolve", async (c) => {
  const post = parsePostUrl(c.req.query("url") ?? "");
  if (!post) throw new PostError("That isn’t a link to a post. Paste one from X or Threads.", 400);

  const provider = providers[post.platform];
  if (!provider) {
    throw new PostError(`${PLATFORM_NAMES[post.platform]} isn’t supported here yet. Paste a link from X or Threads.`);
  }

  const result = await provider(post);
  if (result.items.length === 0) throw new PostError("This post has no video or GIF.", 404);

  // Media links stay valid for days, so a short shared cache is safe.
  c.header("Cache-Control", "public, max-age=60, s-maxage=300");
  return c.json<Post>(result);
});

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
