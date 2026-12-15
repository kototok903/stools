import { Hono } from "hono";
import { serveStatic } from "@hono/bun";
import { app } from "./app.js";

/** Self-hosted entry: the API plus the built frontend. Run `bun run build` first. */
const server = new Hono();

server.route("/", app);
server.use("/assets/*", async (c, next) => {
  await next();
  if (c.res.ok) c.header("Cache-Control", "public, max-age=31536000, immutable");
});
server.use("*", serveStatic({ root: "./dist" }));

export default {
  port: Number(process.env.PORT ?? 3000),
  fetch: server.fetch,
  // Bun hangs up after 10 quiet seconds by default, which is too soon for long videos.
  idleTimeout: 255,
};
