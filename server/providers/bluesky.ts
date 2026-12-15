import type { PostUrl } from "../../shared/post-url.js";
import type { MediaItem, MediaOption, Post } from "../../shared/types.js";
import { PostError } from "../errors.js";
import { tidyText } from "../text.js";

const API = "https://public.api.bsky.app/xrpc";

/** The parts we use of Bluesky's public API. */
interface PostView {
  author: { did: string; handle: string };
  record: PostRecord;
  embed?: EmbedView;
}

interface PostRecord {
  text?: string;
  embed?: Embed;
}

interface Size {
  width: number;
  height: number;
}

/** An uploaded file, kept on the server the author's account lives on. */
interface BlobRef {
  ref: { $link: string };
  mimeType: string;
  size: number;
}

/** What the author attached. The fields depend on the kind of attachment, so most are missing. */
interface Embed {
  images?: ImageEmbed[];
  /** Newer posts use this for larger sets of images. */
  items?: ImageEmbed[];
  video?: BlobRef;
  aspectRatio?: Size;
  presentation?: string;
  external?: { uri: string };
  /** Present when the post has both media and a quote. */
  media?: Embed;
}

interface ImageEmbed {
  image?: BlobRef;
  aspectRatio?: Size;
}

/** The same attachments in the same order, with links to resized copies. */
interface EmbedView {
  images?: { fullsize: string }[];
  items?: { fullsize?: string }[];
  thumbnail?: string;
  playlist?: string;
  media?: EmbedView;
  /** A quoted post, one level deeper when there's also media. */
  record?: QuotedPost | { record?: QuotedPost };
}

interface QuotedPost {
  author?: PostView["author"];
  value?: PostRecord;
  embeds?: EmbedView[];
}

/** A smaller copy of a video, split into many short files. */
interface Stream extends Size {
  url: string;
}

export async function bluesky({ url }: PostUrl): Promise<Post> {
  const [, , actor, , id] = new URL(url).pathname.split("/");
  const query = new URLSearchParams({ uri: `at://${actor}/app.bsky.feed.post/${id}`, depth: "0", parentHeight: "0" });
  const response = await fetch(`${API}/app.bsky.feed.getPostThread?${query}`, { signal: AbortSignal.timeout(8000) });
  const answer = (await response.json()) as { thread?: { post?: PostView }; error?: string };
  if (answer.error === "NotFound") throw new PostError("This Bluesky post doesn’t exist. It may be deleted.", 404);
  if (!response.ok) throw new Error(`Bluesky returned ${response.status}`);
  if (!answer.thread?.post?.record) throw new PostError("Bluesky won’t show this post.", 404);

  const post = pickSource(answer.thread.post);
  const embed = post.record.embed?.media ?? post.record.embed;
  const view = post.embed?.media ?? post.embed;
  const [host, streams] = await Promise.all([
    embed?.images || embed?.items || embed?.video ? findHost(post.author.did) : "",
    view?.playlist && embed?.presentation !== "gif" ? findStreams(view.playlist) : [],
  ]);
  return toPost(id!, post, host, streams);
}

/** A post that only quotes someone's media is usually shared for that media. */
export function pickSource(post: PostView): PostView {
  if (hasMedia(post.record)) return post;
  const record = post.embed?.record;
  const quoted = record && "record" in record ? record.record : (record as QuotedPost | undefined);
  if (!quoted?.author || !quoted.value || !hasMedia(quoted.value)) return post;
  return { author: quoted.author, record: quoted.value, embed: quoted.embeds?.[0] };
}

function hasMedia({ embed }: PostRecord): boolean {
  const media = embed?.media ?? embed;
  return Boolean(media?.images || media?.items || media?.video || (media?.external && toLinkedGif(media.external.uri)));
}

/** Accounts can live on any server, and the account's public record says which. */
async function findHost(did: string): Promise<string> {
  const url = did.startsWith("did:web:")
    ? `https://${did.slice("did:web:".length)}/.well-known/did.json`
    : `https://plc.directory/${did}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error(`No account record for ${did}: ${response.status}`);
  const { service = [] } = (await response.json()) as { service?: { id: string; serviceEndpoint: string }[] };
  const host = service.find(({ id }) => id.endsWith("#atproto_pds"))?.serviceEndpoint;
  if (!host) throw new Error(`No server listed for ${did}`);
  return host;
}

/** Smaller copies are a bonus, so a failure here isn't a problem. */
async function findStreams(playlist: string): Promise<Stream[]> {
  try {
    const response = await fetch(playlist, { signal: AbortSignal.timeout(4000) });
    return response.ok ? parseStreams(await response.text(), playlist) : [];
  } catch {
    return [];
  }
}

export function parseStreams(text: string, playlist: string): Stream[] {
  return [...text.matchAll(/RESOLUTION=(\d+)x(\d+).*\r?\n([^#\s]+)/g)].map(([, width, height, path]) => ({
    width: Number(width),
    height: Number(height),
    url: new URL(path!, playlist).href,
  }));
}

export function toPost(id: string, { author, record, embed: view }: PostView, host: string, streams: Stream[]): Post {
  const fileUrl = (file: BlobRef) =>
    `${host}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(author.did)}&cid=${file.ref.$link}`;
  return {
    platform: "bluesky",
    id,
    author: author.handle,
    text: tidyText(record.text ?? ""),
    items: toItems(record.embed?.media ?? record.embed ?? {}, view?.media ?? view ?? {}, fileUrl, streams),
  };
}

function toItems(embed: Embed, view: EmbedView, fileUrl: (file: BlobRef) => string, streams: Stream[]): MediaItem[] {
  if (embed.video) return [toVideo(embed, embed.video, view, fileUrl(embed.video), streams)];

  if (embed.external) {
    const gif = toLinkedGif(embed.external.uri);
    return gif ? [gif] : [];
  }

  const copies = view.images ?? view.items ?? [];
  return (embed.images ?? embed.items ?? []).flatMap(({ image, aspectRatio }, index) =>
    image ? toImage(image, aspectRatio, fileUrl(image), copies[index]?.fullsize) : [],
  );
}

function toVideo(embed: Embed, file: BlobRef, view: EmbedView, url: string, streams: Stream[]): MediaItem {
  const { width, height } = embed.aspectRatio ?? { width: 16, height: 9 };
  const item = { width, height, poster: view.thumbnail, preview: url };
  if (embed.presentation === "gif") {
    // Bluesky stores uploaded GIFs as MP4 files, so a real GIF has to be made from one.
    const options: MediaOption[] = [
      { label: "GIF", ext: "gif", delivery: { type: "gif", url } },
      { label: "MP4", ext: "mp4", size: file.size, delivery: { type: "direct", url } },
    ];
    return { ...item, kind: "gif", options };
  }

  // The size comes from the author's app, so it can be off, or only a shape like 16 by 9.
  const side = Math.min(width, height);
  const smaller = streams
    .filter((stream) => side < 100 || Math.min(stream.width, stream.height) < side)
    .sort((a, b) => b.width - a.width)
    .map<MediaOption>((stream) => ({
      label: `${Math.min(stream.width, stream.height)}p`,
      ext: "mp4",
      delivery: { type: "stream", url: stream.url },
    }));
  const original: MediaOption = {
    label: "Original",
    ext: "mp4",
    size: file.size,
    delivery: { type: "direct", url },
  };
  return { ...item, kind: "video", options: [original, ...smaller] };
}

function toImage(file: BlobRef, ratio: Size | undefined, url: string, copy: string | undefined): MediaItem {
  const type = file.mimeType.split("/")[1];
  const ext = type === "png" || type === "webp" || type === "gif" ? type : "jpg";
  return {
    kind: "image",
    width: ratio?.width ?? 1,
    height: ratio?.height ?? 1,
    preview: copy ?? url,
    options: [{ label: ext.toUpperCase(), ext, size: file.size, delivery: { type: "direct", url } }],
  };
}

/** GIFs from the app's GIF search are links to Tenor or Klipy, which keep an MP4 copy next to them. */
export function toLinkedGif(link: string): MediaItem | null {
  if (!URL.canParse(link)) return null;
  const { hostname, origin, pathname, searchParams } = new URL(link);
  if (!pathname.endsWith(".gif")) return null;

  let mp4: string;
  const copy = searchParams.get("mp4");
  if (hostname === "media.tenor.com") {
    // The last letters of the ID stand for the format.
    mp4 = origin + pathname.replace(/AAAAC\/([^/]+)\.gif$/, "AAAPo/$1.mp4");
    if (!mp4.endsWith(".mp4")) return null;
  } else if (hostname === "static.klipy.com" && copy) {
    mp4 = origin + pathname.replace(/[^/]+$/, `${encodeURIComponent(copy)}.mp4`);
  } else {
    return null;
  }

  return {
    kind: "gif",
    width: Number(searchParams.get("ww")) || 1,
    height: Number(searchParams.get("hh")) || 1,
    preview: mp4,
    options: [
      { label: "GIF", ext: "gif", delivery: { type: "direct", url: origin + pathname } },
      { label: "MP4", ext: "mp4", delivery: { type: "direct", url: mp4 } },
    ],
  };
}
