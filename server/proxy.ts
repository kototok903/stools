import { PostError } from "./errors.js";

/** Media servers we pass files along from. A leading dot stands for any subdomain. */
const HOSTS = [
  // These don't let other sites read their files, so the browser always has to get them through us.
  "i.pinimg.com",
  "v1.pinimg.com",
  "i.ytimg.com",
  // Some browsers block these as trackers, like Firefox with strict tracking protection.
  "video.twimg.com",
  "pbs.twimg.com",
  ".cdninstagram.com",
  ".fbcdn.net",
  ".tiktokcdn.com",
  ".tiktokcdn-us.com",
  ".tiktokcdn-eu.com",
];

function isAllowed(host: string): boolean {
  return HOSTS.some((allowed) => (allowed.startsWith(".") ? host.endsWith(allowed) : host === allowed));
}

/** Passes a file along as it arrives. Returns null for anything that isn't one of those servers' files. */
export async function openMedia(path: string, request: Request): Promise<Response | null> {
  const url = new URL(`https://${path}`);
  if (!isAllowed(url.host)) return null;

  // Compressed files would no longer match their stated size.
  const asked = new Headers({ "Accept-Encoding": "identity" });
  // Video players ask for parts of a file to skip around in it.
  const range = request.headers.get("range");
  if (range) asked.set("Range", range);

  const { method, signal } = request;
  const response = await fetch(url, { method, headers: asked, redirect: "error", signal });
  if (!response.ok) throw new PostError("The site won’t give out this file. The link may have expired.", 502);

  const headers = new Headers({
    "Cache-Control": "no-store",
    // Nothing from another site should ever run as a page of ours.
    "Content-Security-Policy": "sandbox",
    "X-Content-Type-Options": "nosniff",
  });
  for (const name of ["Content-Type", "Content-Range", "Accept-Ranges"]) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }
  const size = response.headers.get("content-length");
  if (size) {
    headers.set("Content-Length", size);
    // Bun drops the usual header when passing a file along, and the progress bar needs it.
    headers.set("X-File-Size", size);
  }
  return new Response(response.body, { status: response.status, headers });
}
