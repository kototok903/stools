import type { PostUrl } from "../shared/post-url.js";
import type { Post } from "../shared/types.js";

/** What this server can do besides looking up posts. Providers return the best result these allow. */
export interface Capabilities {
  /** Files may pass through the server, for sites that don't let the browser read them. */
  proxy: boolean;
  /** The server can run yt-dlp and keep files between requests. */
  ytDlp: boolean;
}

/** Looks up a post on one platform. */
export type Provider = (post: PostUrl, server: Capabilities) => Promise<Post>;
