import type { Platform } from "./types.js";

export interface PostUrl {
  platform: Platform;
  /** Normalized link, rebuilt from the parts we recognize. */
  url: string;
  /** Missing for share links, which only reveal the post after a redirect. */
  id?: string;
}

export const NOT_A_POST = "That isn’t a link to a post. Paste one from X, Bluesky, Threads, Instagram, TikTok, Pinterest or YouTube, or to a Facebook video.";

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

  if (host === "instagram.com" || host === "instagr.am") {
    const share = path.match(/^\/share\/(?:(?:p|reel)\/)?[\w-]+/);
    if (share) return { platform: "instagram", url: `https://www.instagram.com${share[0]}/` };
    const id = path.match(/^(?:\/[\w.]+)?\/(?:p|reels?|tv)\/(?!audio\/)([\w-]+)/)?.[1];
    return id ? { platform: "instagram", id, url: `https://www.instagram.com/p/${id}/` } : null;
  }

  // Only videos, so links to other posts aren't recognized.
  if (host === "facebook.com" || host === "web.facebook.com") {
    const id =
      path.match(/^\/(?:reel|[\w.-]+\/videos(?:\/[^/]+)?)\/(\d+)\/?$/)?.[1] ??
      (/^\/(?:watch(?:\/live)?|video\.php)\/?$/.test(path) ? url.searchParams.get("v")?.match(/^\d+$/)?.[0] : undefined);
    if (id) return { platform: "facebook", id, url: `https://www.facebook.com/watch/?v=${id}` };
    const share = path.match(/^\/share\/(?:[rv]\/)?\w+/);
    return share ? { platform: "facebook", url: `https://www.facebook.com${share[0]}/` } : null;
  }

  if (host === "fb.watch") {
    const code = path.match(/^\/([\w-]+)\/?$/)?.[1];
    return code ? { platform: "facebook", url: `https://fb.watch/${code}/` } : null;
  }

  if (host === "tiktok.com") {
    const id = path.match(/^\/(?:@[\w.-]*\/(?:video|photo)|v)\/(\d+)/)?.[1];
    if (id) return { platform: "tiktok", id, url: `https://www.tiktok.com/@/video/${id}` };
    const share = path.match(/^\/t\/\w+/);
    return share ? { platform: "tiktok", url: `https://www.tiktok.com${share[0]}/` } : null;
  }

  if (host === "vm.tiktok.com" || host === "vt.tiktok.com") {
    const code = path.match(/^\/(\w+)\/?$/)?.[1];
    return code ? { platform: "tiktok", url: `https://${host}/${code}/` } : null;
  }

  if (host === "bsky.app") {
    const post = path.match(/^\/profile\/[\w.:-]+\/post\/([\w-]+)/);
    return post ? { platform: "bluesky", id: post[1], url: `https://bsky.app${post[0]}` } : null;
  }

  // Every country has its own address, like pinterest.ca or br.pinterest.com.
  if (/^(?:\w+\.)?pinterest\.(?:com?\.)?\w{2,3}$/.test(host)) {
    const id = path.match(/^\/pin\/(?:[^/]*--)?(\d+)(?:\/|$)/)?.[1];
    return id ? { platform: "pinterest", id, url: `https://www.pinterest.com/pin/${id}/` } : null;
  }

  if (host === "pin.it") {
    const code = path.match(/^\/(\w+)\/?$/)?.[1];
    return code ? { platform: "pinterest", url: `https://pin.it/${code}` } : null;
  }

  if (host === "youtu.be" || host === "youtube.com" || host === "music.youtube.com") {
    const id =
      host === "youtu.be"
        ? path.slice(1)
        : (path.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1] ?? url.searchParams.get("v") ?? "");
    if (!/^[\w-]{11}$/.test(id)) return null;
    const video = `https://www.youtube.com/watch?v=${id}`;
    // Replies have the comment's id and their own, with a dot in between.
    const comment = url.searchParams.get("lc")?.match(/^[\w-]{10,}(?:\.[\w-]+)?$/)?.[0];
    return comment
      ? { platform: "youtube-comment", id: comment, url: `${video}&lc=${comment}` }
      : { platform: "youtube", id, url: video };
  }

  return null;
}
