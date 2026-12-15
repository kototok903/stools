import { useEffect, useState } from "preact/hooks";
import type { MediaOption } from "../../shared/types";

/** Asks the file's server for its size, so results can show before every size is known. */
export function useFileSize({ size, delivery }: MediaOption): number | undefined {
  const [found, setFound] = useState(size);
  const url = delivery.type === "direct" ? delivery.url : undefined;

  useEffect(() => {
    if (size || !url) return;
    const controller = new AbortController();
    fetch(url, { method: "HEAD", signal: controller.signal })
      .then((response) => response.ok && setFound(Number(response.headers.get("content-length")) || undefined))
      .catch(() => {}); // The size is a bonus. The button works without it.
    return () => controller.abort();
  }, [size, url]);

  return found;
}
