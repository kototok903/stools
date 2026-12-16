# STools

Save images, videos, and GIFs from social media posts. You can pick download quality when available.

Built with Vite, Preact and Hono. For most sites, the server only looks up a post's media links. The browser downloads the files straight from the source, and joins tracks or makes GIFs itself when needed. Pinterest doesn't allow that, so its files pass through the server. YouTube videos are downloaded by the server first, using [yt-dlp](https://github.com/yt-dlp/yt-dlp).

## Supported Social Media

- Twitter/X
- Bluesky
- Threads
- Instagram
- Pinterest (needs `ALLOW_PROXY`)
- YouTube (needs `ALLOW_PROXY` and yt-dlp)
  - GIFs in comments (need only `ALLOW_PROXY`). Click a comment's date to get its link.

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

- **Vercel**: import the repo and set `ALLOW_PROXY=false` in the project's environment variables (see below). `vercel.json` has all other settings.
- **Your own machine**: `bun run build && bun run start`.
  - Uses port 3000, or whatever `PORT` is set to.

### Passing files through the server

Pinterest and YouTube files have to pass through the server. This is on by default. Set the `ALLOW_PROXY=false` environment variable to turn it off, along with those two platforms.

Turn it off if hosting on services that don't allow using themselves as proxies (e.g., Vercel).

### YouTube

YouTube videos need yt-dlp and ffmpeg on the computer running the server. On a Mac:

```sh
brew install yt-dlp ffmpeg
```

YouTube changes often, so if videos stop working, update yt-dlp first (`brew upgrade yt-dlp`).

Optional settings, as environment variables:

- `YTDLP_PATH`: where yt-dlp is, if it isn't on your `PATH`.
- `YTDLP_ARGS`: extra yt-dlp options. If YouTube asks to confirm you're not a bot, `--cookies-from-browser firefox` uses your login from that browser.

Finished videos stay in the system's temporary folder for at least an hour, and are removed the next time someone saves a YouTube video.

## Structure

- `src/`: the frontend
- `server/app.ts`: the API, shared by both setups. `api/index.ts` runs it on Vercel and `server/serve.ts` runs it elsewhere.
- `server/providers/`: one file per platform. To add a platform, recognize its links in `shared/post-url.ts`, name it in `shared/platforms.ts`, and list its provider in `server/providers/index.ts`. If it needs more from the server than looking up posts, list that under `needs` in `shared/platforms.ts`, and it's turned off on servers that don't offer it.

Apart from Bluesky, none of these sites have an official way to do this, so a provider can break when a site changes.

### Notes

STools does _not_ stand for Stealing Tools.
