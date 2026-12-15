/** One quality of a video that's split into many short files. */
export interface Stream {
  width: number;
  height: number;
  /** Link to the list of files. */
  url: string;
}

/** Gets the qualities listed in an HLS playlist. Returns none if it can't be loaded. */
export async function findStreams(playlist: string): Promise<Stream[]> {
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
