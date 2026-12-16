/** Turns a media link into one that goes through our server. The path stays the same, so playlists keep working. */
export function viaProxy(url: string): string {
  const { host, pathname, search } = new URL(url);
  return `/api/media/${host}${pathname}${search}`;
}
