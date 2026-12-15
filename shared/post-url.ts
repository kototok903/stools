import type { Platform } from "./types.js";

export interface PostUrl {
  platform: Platform;
  /** Normalized link, rebuilt from the parts we recognize. */
  url: string;
  /** Missing for share links, which only reveal the post after a redirect. */
  id?: string;
}

export const PLATFORM_NAMES: Record<Platform, string> = {
  x: "X",
  threads: "Threads",
  youtube: "YouTube",
};

/** Works out which platform a pasted link belongs to. Returns null if it isn't a post link. */
export function parsePostUrl(input: string): PostUrl | null {
  const text = input.trim();
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^(www|mobile|m)\./, "");
  const path = url.pathname;

  if (host === "x.com" || host === "twitter.com") {
    const id = path.match(/\/status(?:es)?\/(\d+)/)?.[1];
    return id ? { platform: "x", id, url: `https://x.com/i/status/${id}` } : null;
  }

  if (host === "threads.com" || host === "threads.net") {
    const post = path.match(/^\/(?:@[\w.]+\/post|t)\/([\w-]+)/);
    if (post) return { platform: "threads", id: post[1], url: `https://www.threads.com${post[0]}` };
    const share = path.match(/^\/share\/[\w-]+/);
    return share ? { platform: "threads", url: `https://www.threads.com${share[0]}/` } : null;
  }

  if (host === "youtu.be" || host === "youtube.com" || host === "music.youtube.com") {
    const id =
      host === "youtu.be"
        ? path.match(/^\/([\w-]{11})/)?.[1]
        : (path.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/)?.[1] ?? url.searchParams.get("v"));
    return id ? { platform: "youtube", id, url: `https://www.youtube.com/watch?v=${id}` } : null;
  }

  return null;
}
