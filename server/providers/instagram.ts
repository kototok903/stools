import type { PostUrl } from "../../shared/post-url.js";
import type { Post } from "../../shared/types.js";
import { tidyText } from "../text.js";
import { fetchMetaPost, type MetaPost, toItems } from "./meta.js";

export function instagram({ url }: PostUrl): Promise<Post> {
  return fetchMetaPost("Instagram", url, /\/(?:p|reels?|tv)\/([\w-]+)/, toPost);
}

export function toPost(code: string, post: MetaPost): Post {
  return {
    platform: "instagram",
    id: code,
    author: post.user?.username ?? "instagram",
    text: tidyText(post.caption?.text ?? ""),
    items: toItems(post),
  };
}
