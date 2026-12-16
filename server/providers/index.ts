import type { PostUrl } from "../../shared/post-url.js";
import type { Platform, Post } from "../../shared/types.js";
import { bluesky } from "./bluesky.js";
import { instagram } from "./instagram.js";
import { pinterest } from "./pinterest.js";
import { threads } from "./threads.js";
import { x } from "./x.js";
import { youtube } from "./youtube.js";
import { youtubeComment } from "./youtube-comment.js";

export type Provider = (post: PostUrl) => Promise<Post>;

export const providers: Record<Platform, Provider> = {
  x,
  threads,
  instagram,
  bluesky,
  pinterest,
  youtube,
  "youtube-comment": youtubeComment,
};
