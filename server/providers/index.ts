import type { Platform } from "../../shared/types.js";
import type { Provider } from "../provider.js";
import { bluesky } from "./bluesky.js";
import { facebook } from "./facebook.js";
import { instagram } from "./instagram.js";
import { pinterest } from "./pinterest.js";
import { threads } from "./threads.js";
import { tiktok } from "./tiktok.js";
import { x } from "./x.js";
import { youtube } from "./youtube.js";
import { youtubeComment } from "./youtube-comment.js";

export const providers: Record<Platform, Provider> = {
  x,
  threads,
  instagram,
  facebook,
  tiktok,
  bluesky,
  pinterest,
  youtube,
  "youtube-comment": youtubeComment,
};
