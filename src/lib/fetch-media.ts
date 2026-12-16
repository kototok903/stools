import { viaProxy } from "../../shared/via-proxy";

/** The browser can't reach the file, and our server can't help. Browsers don't say why, so blocking is a guess. */
export class BlockedError extends Error {
  constructor(readonly url: string) {
    super("Couldn’t reach this file. Your browser may be blocking it. Try turning off tracking protection or ad blocking for this page.");
  }
}

/**
 * Gets a file from its own site, or through our server if the browser can't reach it.
 * Firefox, for example, can block the media servers of X and Instagram as trackers.
 */
export async function fetchMedia(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (reason) {
    if (init?.signal?.aborted) throw reason;
  }

  const isOurs = new URL(url, location.href).origin === location.origin;
  const response = isOurs ? null : await fetch(viaProxy(url), init).catch(() => null);
  if (!response) throw new Error("Couldn’t reach STools. Check your connection and try again.");
  // The server doesn't pass along files from this site, or from any. Other errors come from the site itself.
  if (response.status === 404) throw new BlockedError(url);
  return response;
}
