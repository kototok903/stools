/** Media servers that don't let other sites read their files, so the browser has to get them through us. */
const HOSTS = ["i.pinimg.com", "v1.pinimg.com", "i.ytimg.com"];

/** Turns a media link into one that goes through our server. The path stays the same, so playlists keep working. */
export function viaProxy(url: string): string {
  const { host, pathname, search } = new URL(url);
  return `/api/media/${host}${pathname}${search}`;
}

/** Passes a file along as it arrives. Returns null for anything that isn't one of those servers' files. */
export async function openMedia(path: string, signal: AbortSignal): Promise<Response | null> {
  const url = new URL(`https://${path}`);
  if (!HOSTS.includes(url.host)) return null;

  // Compressed files would no longer match their stated size.
  const response = await fetch(url, { headers: { "Accept-Encoding": "identity" }, redirect: "error", signal });
  if (!response.ok) return null;

  const headers = new Headers({
    "Cache-Control": "no-store",
    // Nothing from another site should ever run as a page of ours.
    "Content-Security-Policy": "sandbox",
    "X-Content-Type-Options": "nosniff",
  });
  const type = response.headers.get("content-type");
  if (type) headers.set("Content-Type", type);
  const size = response.headers.get("content-length");
  if (size) {
    headers.set("Content-Length", size);
    // Bun drops the usual header when passing a file along, and the progress bar needs it.
    headers.set("X-File-Size", size);
  }
  return new Response(response.body, { headers });
}
