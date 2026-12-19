import type { PostUrl } from "../../shared/post-url.js";
import type { ImageExt, MediaItem, MediaOption, Post } from "../../shared/types.js";
import { withAudio } from "../audio.js";
import { PostError } from "../errors.js";
import { tidyText } from "../text.js";

/** The parts we use of X's embed API, which powers embedded posts on other sites. */
interface Tweet {
  __typename?: string;
  text?: string;
  user?: { screen_name?: string };
  entities?: { urls?: { url: string; display_url: string }[] };
  card?: { name?: string };
  /** Present when `text` is only the start of a long post. */
  note_tweet?: unknown;
  mediaDetails?: TweetMedia[];
  quoted_tweet?: Tweet;
}

interface TweetMedia {
  type: string;
  media_url_https?: string;
  original_info?: { width: number; height: number };
  video_info?: { variants: Variant[] };
}

interface Variant {
  content_type?: string;
  bitrate?: number;
  url: string;
}

/** The parts we use of api.fxtwitter.com. */
interface FxTweet {
  text?: string;
  author?: { screen_name?: string };
  media?: { all?: FxMedia[] };
  quote?: FxTweet;
}

interface FxMedia {
  type: string;
  url?: string;
  width?: number;
  height?: number;
  thumbnail_url?: string;
  variants?: Variant[];
}

export async function x({ id }: PostUrl): Promise<Post> {
  const post = await fetchPost(id!);
  return { ...post, items: await Promise.all(post.items.map((item) => withAudio(item))) };
}

async function fetchPost(id: string): Promise<Post> {
  const tweet = await fetchTweet(id);
  if (tweet?.__typename === "Tweet") {
    const post = toPost(id, tweet);
    if (post.items.length > 0 || !needsFallback(tweet)) return post;
  }

  const fallback = await fetchFxTweet(id);
  if (fallback) return toPost(id, fromFx(fallback));
  if (tweet?.__typename === "Tweet") return toPost(id, tweet);
  throw new PostError("X won’t show this post. It may be deleted, private or age-restricted.", 404);
}

/** The embed API leaves out videos inside cards, such as ads, and the rest of long posts. */
function needsFallback({ card, note_tweet }: Tweet): boolean {
  const isPlainCard = /^(summary|poll\dchoice_(text_only|image))/.test(card?.name ?? "");
  return Boolean(note_tweet || (card && !isPlainCard));
}

/** Returns null when the embed API has no answer, so the fxtwitter fallback gets a turn. */
async function fetchTweet(id: string): Promise<Tweet | null> {
  try {
    // The token has to be there, but its value isn't checked.
    const response = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=a`, {
      signal: AbortSignal.timeout(8000),
    });
    // X sometimes refuses the embed API outright (403 for every post), not only for missing ones.
    if (!response.ok) {
      if (response.status !== 404) console.warn(`X embed API returned ${response.status} for ${id}`);
      return null;
    }
    return (await response.json()) as Tweet;
  } catch (error) {
    console.warn(`X embed API failed for ${id}:`, error);
    return null;
  }
}

async function fetchFxTweet(id: string): Promise<FxTweet | null> {
  try {
    const response = await fetch(`https://api.fxtwitter.com/status/${id}`, {
      headers: { "User-Agent": "STools/1.0" },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    return ((await response.json()) as { tweet?: FxTweet }).tweet ?? null;
  } catch {
    return null;
  }
}

function fromFx(tweet: FxTweet): Tweet {
  return {
    text: tweet.text,
    user: tweet.author,
    quoted_tweet: tweet.quote && fromFx(tweet.quote),
    mediaDetails: tweet.media?.all?.map((media) => ({
      type: media.type === "gif" ? "animated_gif" : media.type,
      media_url_https: media.type === "photo" ? media.url?.split("?")[0] : media.thumbnail_url,
      original_info: { width: media.width ?? 0, height: media.height ?? 0 },
      video_info: { variants: media.variants ?? [] },
    })),
  };
}

export function toPost(id: string, tweet: Tweet): Post {
  const ownItems = toItems(tweet);
  const quotedItems = ownItems.length === 0 && tweet.quoted_tweet ? toItems(tweet.quoted_tweet) : [];
  // A post that only quotes someone's media is usually shared for that media.
  const source = quotedItems.length > 0 ? tweet.quoted_tweet! : tweet;
  return {
    platform: "x",
    id,
    author: source.user?.screen_name ?? "x",
    text: cleanText(source),
    items: source === tweet ? ownItems : quotedItems,
  };
}

function toItems(tweet: Tweet): MediaItem[] {
  return (tweet.mediaDetails ?? []).flatMap<MediaItem>((media) => {
    if (media.type === "photo") return toImage(media) ?? [];

    const files = (media.video_info?.variants ?? [])
      // Anything else is a streaming playlist.
      .filter((variant) => variant.content_type === "video/mp4" || /\.mp4(\?|$)/.test(variant.url))
      .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
    const best = files[0];
    if (!best) return [];

    const { width = 0, height = 0 } = media.original_info ?? {};
    const isGif = media.type === "animated_gif";
    const options: MediaOption[] = isGif
      ? [
          // X stores GIFs as MP4 files, so a real GIF has to be made from one.
          { label: "GIF", ext: "gif", delivery: { type: "gif", url: best.url } },
          { label: "MP4", ext: "mp4", delivery: { type: "direct", url: best.url } },
        ]
      : files.map((file) => ({
          label: qualityLabel(file.url, width, height),
          ext: "mp4",
          delivery: { type: "direct", url: file.url },
        }));

    return [
      {
        kind: isGif ? "gif" : "video",
        width: width || 16,
        height: height || 9,
        poster: media.media_url_https,
        preview: best.url,
        options,
      } satisfies MediaItem,
    ];
  });
}

function toImage({ media_url_https: url, original_info }: TweetMedia): MediaItem | null {
  if (!url) return null;
  const ext: ImageExt = url.endsWith(".png") ? "png" : url.endsWith(".webp") ? "webp" : "jpg";
  return {
    kind: "image",
    width: original_info?.width || 1,
    height: original_info?.height || 1,
    preview: `${url}?name=medium`,
    options: [{ label: ext.toUpperCase(), ext, delivery: { type: "direct", url: `${url}?name=orig` } }],
  };
}

/** Video links contain their resolution, e.g. /vid/avc1/1280x720/. */
function qualityLabel(url: string, width: number, height: number): string {
  const size = url.match(/\/(\d+)x(\d+)\//);
  const shortSide = size ? Math.min(Number(size[1]), Number(size[2])) : Math.min(width, height);
  return shortSide > 0 ? `${shortSide}p` : "MP4";
}

function cleanText({ text = "", entities }: Tweet): string {
  const links = new Map(entities?.urls?.map((link) => [link.url, link.display_url]));
  return tidyText(
    text
      // Links that aren't listed only point to the post's own media.
      .replace(/https:\/\/t\.co\/\w+/g, (url) => links.get(url) ?? "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&"),
  );
}
