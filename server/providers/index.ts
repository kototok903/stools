import type { PostUrl } from "../../shared/post-url.js";
import type { Platform, Post } from "../../shared/types.js";
import { threads } from "./threads.js";
import { x } from "./x.js";

export type Provider = (post: PostUrl) => Promise<Post>;

/** YouTube will join this list only on servers that have yt-dlp installed. */
export const providers: Partial<Record<Platform, Provider>> = { x, threads };
