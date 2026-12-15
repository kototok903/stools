import type { PostUrl } from "../../shared/post-url.js";
import type { Platform, Post } from "../../shared/types.js";
import { bluesky } from "./bluesky.js";
import { instagram } from "./instagram.js";
import { pinterest } from "./pinterest.js";
import { threads } from "./threads.js";
import { x } from "./x.js";
import { youtube } from "./youtube.js";

export type Provider = (post: PostUrl) => Promise<Post>;

/** YouTube needs yt-dlp on the server. Without it, as on Vercel, it answers with an explanation. */
export const providers: Record<Platform, Provider> = { x, threads, instagram, bluesky, pinterest, youtube };
