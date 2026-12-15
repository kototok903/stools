# STools

Save images, videos, and GIFs from social media posts. You can pick download quality when available.

Built with Vite, Preact and Hono. The server only looks up a post's media links. The browser downloads the files straight from the source, and joins tracks or makes GIFs itself when needed.

## Supported Social Media

- Twitter/X
- Threads

## Development

```sh
# Run
bun i
bun dev # frontend and API at http://localhost:5173

# Test
bun run test
bun run typecheck
```

## Usage

- **Vercel:** import the repo. `vercel.json` has the settings.
- **Your own machine:** `bun run build && bun run start`. Uses port 3000, or whatever `PORT` is set to.

## Structure

- `src/`: the frontend
- `server/app.ts`: the API, shared by both setups. `api/index.ts` runs it on Vercel and `server/serve.ts` runs it elsewhere.
- `server/providers/`: one file per platform. To add a platform, recognize its links in `shared/post-url.ts` and list its provider in `server/providers/index.ts`.

X and Threads have no official way to do this, so a provider can break when a site changes.

### Notes

STools does _not_ stand for Stealing Tools.
