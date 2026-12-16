import { getRequestListener } from "@hono/node-server";
import preact from "@preact/preset-vite";
import { defineConfig, type Plugin } from "vite";

/** Runs the API inside the Vite dev server, so `bun dev` is the only process needed. */
function api(): Plugin {
  return {
    name: "stools-api",
    configureServer(server) {
      const listener = getRequestListener(async (request) => {
        const { createApp } = await server.ssrLoadModule("/server/app.ts");
        return createApp({ ytDlp: true }).fetch(request);
      });
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith("/api/")) void listener(req, res);
        else next();
      });
    },
  };
}

export default defineConfig({
  plugins: [preact(), api()],
  // Safari can't run `using` yet. Builds already account for that, but the dev server doesn't by default.
  oxc: { target: "es2022" },
});
