import type { Capabilities, Platform } from "../../shared/types";

export interface Support {
  /** What to know before using the platform. Left out when everything works. */
  note?: string;
  /** Nothing from the platform can be saved. */
  isOff?: boolean;
}

/** How well a platform works on this server. While that's unknown (null), assumes the server can do everything. */
export function describeSupport(platform: Platform, server: Capabilities | null): Support {
  const { proxy, ytDlp } = server ?? { proxy: true, ytDlp: true };
  switch (platform) {
    case "facebook":
      return { note: "Videos and reels only" };
    case "pinterest":
      return proxy ? {} : { note: "Save some manually" };
    case "youtube":
      if (!proxy) return { note: "Turned off on this server", isOff: true };
      return ytDlp ? {} : { note: "Needs yt-dlp on the server", isOff: true };
    case "youtube-comment":
      return proxy ? {} : { note: "Save manually" };
    default:
      return {};
  }
}
