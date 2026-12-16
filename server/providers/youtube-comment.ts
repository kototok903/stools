import type { PostUrl } from "../../shared/post-url.js";
import type { MediaItem, Post } from "../../shared/types.js";
import { viaProxy } from "../../shared/via-proxy.js";
import { PostError } from "../errors.js";
import type { Capabilities } from "../provider.js";
import { tidyText } from "../text.js";

/** The parts we use of YouTube's answer. The layout only has keys, which lead to the contents in `mutations`. */
export interface CommentsPage {
  onResponseReceivedEndpoints?: unknown;
  frameworkUpdates?: { entityBatchUpdate?: { mutations?: { entityKey?: string; payload?: Payload }[] } };
}

interface Payload {
  commentEntityPayload?: {
    properties?: { content?: { content?: string } };
    author?: { displayName?: string };
  };
  commentSurfaceEntityPayload?: {
    imageAttachmentViewModel?: {
      commentImageAttachmentViewModel?: { image?: { sources?: ImageFile[] } };
    };
  };
}

interface ImageFile {
  url: string;
  width?: number;
  height?: number;
}

interface CommentKeys {
  commentId: string;
  commentKey?: string;
  commentSurfaceKey?: string;
}

/** Finds the GIF in a comment or reply, the same way YouTube's own page loads comments. */
export async function youtubeComment({ id, url }: PostUrl, server: Capabilities): Promise<Post> {
  const videoId = new URL(url).searchParams.get("v")!;
  const response = await fetch("https://www.youtube.com/youtubei/v1/next?prettyPrint=false", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      context: { client: { clientName: "WEB", clientVersion: "2.20261214.11.00", hl: "en" } },
      continuation: commentsToken(videoId, id!),
    }),
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error(`YouTube returned ${response.status}`);

  const post = toCommentPost((await response.json()) as CommentsPage, id!, server);
  if (!post) throw new PostError("This comment doesn’t exist. It may be deleted.", 404);
  return post;
}

export function toCommentPost(page: CommentsPage, commentId: string, { proxy }: Pick<Capabilities, "proxy">): Post | null {
  // YouTube puts the linked comment first, but answers with just the others when it's gone.
  const keys = findKeys(page.onResponseReceivedEndpoints, commentId);
  if (!keys) return null;

  const mutations = page.frameworkUpdates?.entityBatchUpdate?.mutations ?? [];
  const contentsOf = (key?: string) => mutations.find(({ entityKey }) => key && entityKey === key)?.payload;
  const comment = contentsOf(keys.commentKey)?.commentEntityPayload;
  const attachment = contentsOf(keys.commentSurfaceKey)?.commentSurfaceEntityPayload?.imageAttachmentViewModel;
  const gif = attachment?.commentImageAttachmentViewModel?.image?.sources?.[0];

  return {
    platform: "youtube-comment",
    id: commentId,
    author: (comment?.author?.displayName ?? "youtube").replace(/^@/, ""),
    text: tidyText(comment?.properties?.content?.content ?? ""),
    items: gif ? [toItem(gif, proxy)] : [],
  };
}

/** YouTube stores these GIFs as animated WebP files. */
function toItem({ url, width, height }: ImageFile, proxy: boolean): MediaItem {
  const file = viaProxy(url);
  return {
    kind: "image",
    width: width || 1,
    height: height || 1,
    preview: url,
    options: proxy
      ? [
          { label: "GIF", ext: "gif", delivery: { type: "gif", url: file } },
          { label: "WEBP", ext: "webp", delivery: { type: "direct", url: file } },
        ]
      : [],
  };
}

function findKeys(value: unknown, commentId: string): CommentKeys | null {
  if (typeof value !== "object" || value === null) return null;
  if ("commentId" in value && value.commentId === commentId && "commentKey" in value) return value as CommentKeys;
  for (const child of Object.values(value)) {
    const found = findKeys(child, commentId);
    if (found) return found;
  }
  return null;
}

/** Asks for a video's comments, starting with the given one. It's a Protocol Buffers message without a public description. */
export function commentsToken(videoId: string, commentId: string): string {
  const options = [...text(4, videoId), ...number(6, 0), ...number(15, 2), ...text(16, commentId)];
  const message = [
    ...field(2, text(2, videoId)),
    ...number(3, 6),
    ...field(6, [...field(4, options), ...text(8, "comments-section")]),
  ];
  return encodeURIComponent(btoa(String.fromCharCode(...message)));
}

const number = (id: number, value: number) => [...varint(id << 3), ...varint(value)];
const field = (id: number, bytes: number[]) => [...varint((id << 3) | 2), ...varint(bytes.length), ...bytes];
const text = (id: number, value: string) => field(id, [...new TextEncoder().encode(value)]);

function varint(value: number): number[] {
  return value < 128 ? [value] : [(value & 127) | 128, ...varint(value >> 7)];
}
