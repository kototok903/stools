import type { PostUrl } from "../shared/post-url.js";
import type { Capabilities, Post } from "../shared/types.js";

export type { Capabilities };

/** Looks up a post on one platform. */
export type Provider = (post: PostUrl, server: Capabilities) => Promise<Post>;
