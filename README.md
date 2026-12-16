# STools

Save images, videos, GIFs, and audio from social media posts. You can pick download quality when available.

Built with Vite, Preact and Hono. For most platforms, the server only looks up a post's media links. The browser downloads the files straight from the source, and joins tracks, extracts audio or makes GIFs itself when needed. For platforms that don't allow this and as a fallback, the files pass through the server. YouTube videos can be downloaded only by the server, using [yt-dlp](https://github.com/yt-dlp/yt-dlp).

## Supported Social Media

- Twitter/X
- Bluesky
- Threads
- Instagram
- TikTok
- Facebook (videos and reels only)
- Pinterest (better with `ALLOW_PROXY`)
- YouTube and YT Music (needs `ALLOW_PROXY` and yt-dlp)
- YT Comments with GIFs (better with `ALLOW_PROXY`)
  - _Click a comment's date to get its link_

### Audio

Videos and posts with sound can be saved as audio. Files are M4A when available and MP3 otherwise, in the best quality the post comes with. Audio files include the title, artist and cover.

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
- **Your own machine**: Clone the repo, then `bun run build && bun run start`.
  - Uses port 3000, or whatever `PORT` is set to.

### Passing files through the server

Pinterest and YouTube files have to pass through the server. This is on by default. Set the `ALLOW_PROXY=false` environment variable to turn it off. Then:

- **Pinterest images and GIFs, and YouTube comments GIFs** are shown at full quality without save buttons. Save them manually.
- **Pinterest videos** open in a new tab, to save from there.
- **YouTube videos** don't work.
- **Files the browser blocks** have no preview. Videos and images can be opened in a new tab, to save from there, but GIFs don't work.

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
- `server/providers/`: one file per platform. To add a platform, recognize its links in `shared/post-url.ts`, name it in `shared/platforms.ts`, and list its provider in `server/providers/index.ts`. Providers are told what the server can do (`Capabilities` in `server/provider.ts`), and return the best result that allows.

Apart from Bluesky, none of these sites have an official way to do this, so a provider can break when a site changes.

### Notes

STools does _not_ stand for Stealing Tools.
