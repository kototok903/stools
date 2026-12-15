import type { ApiError, Post } from "../../shared/types";

export async function resolvePost(link: string, signal: AbortSignal): Promise<Post> {
  let response: Response;
  try {
    response = await fetch(`/api/resolve?url=${encodeURIComponent(link.trim())}`, { signal });
  } catch {
    throw new Error("Couldn’t reach STools. Check your connection and try again.");
  }
  const body = (await response.json().catch(() => null)) as Post | ApiError | null;
  if (!body || "error" in body) throw new Error(body?.error ?? "Something went wrong. Try again.");
  return body;
}
