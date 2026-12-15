import type { PostUrl } from "../../shared/post-url.js";
import type { Post } from "../../shared/types.js";
import { tidyText } from "../text.js";
import { fetchMetaPost, type MetaPost, toItems } from "./meta.js";

export function threads({ url }: PostUrl): Promise<Post> {
  return fetchMetaPost("Threads", url, /\/(?:post|t)\/([\w-]+)/, toPost);
}

export function toPost(code: string, post: MetaPost): Post {
  const ownItems = toItems(post);
  const quoted = post.text_post_app_info?.share_info?.quoted_post;
  const quotedItems = ownItems.length === 0 && quoted ? toItems(quoted) : [];
  // A post that only quotes someone's media is usually shared for that media.
  const source = quotedItems.length > 0 ? quoted! : post;
  return {
    platform: "threads",
    id: code,
    author: source.user?.username ?? "threads",
    text: tidyText(source.caption?.text ?? ""),
    items: source === post ? ownItems : quotedItems,
  };
}
