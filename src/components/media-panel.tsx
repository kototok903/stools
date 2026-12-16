import hideImage from "@material-symbols/svg-400/sharp/hide_image.svg?raw";
import openInNew from "@material-symbols/svg-400/sharp/open_in_new.svg?raw";
import playArrow from "@material-symbols/svg-400/sharp/play_arrow-fill.svg?raw";
import { useEffect, useState } from "preact/hooks";
import type { MediaItem, MediaOption, Platform } from "../../shared/types";
import { viaProxy } from "../../shared/via-proxy";
import { formatSize } from "../lib/format";
import { useFileSize } from "../lib/use-file-size";
import { BrandIcon } from "./brand-icon";
import { Icon } from "./icon";

interface AboutProps {
  platform: Platform;
  author: string;
  /** The post's own words. */
  text: string;
  /** For example "2 of 3". Empty when the post has a single file. */
  position?: string;
}

interface MediaPanelProps extends AboutProps {
  item: MediaItem;
  disabled: boolean;
  onSave: (option: MediaOption) => void;
}

export function MediaPanel({ item, disabled, onSave, ...about }: MediaPanelProps) {
  return (
    <section class="panel">
      <Preview item={item} />
      <div class="options">
        <About {...about} />
        {item.options.map((option) => (
          <OptionButton key={option.label} option={option} disabled={disabled} onSave={onSave} />
        ))}
      </div>
    </section>
  );
}

/** Shown for posts without media, so it's clear the right post was found. */
export function EmptyPanel(about: AboutProps) {
  return (
    <section class="panel">
      <div class="preview empty">
        <Icon svg={hideImage} />
        No media to save
      </div>
      <About {...about} />
    </section>
  );
}

function About({ platform, author, text, position }: AboutProps) {
  return (
    <div class="about">
      <h2>
        <BrandIcon brand={platform} />
        <span>@{author}</span>
      </h2>
      {position && <span class="position">{position}</span>}
      {text && <p>{text}</p>}
    </div>
  );
}

function Preview({ item }: { item: MediaItem }) {
  if (item.kind === "image") return <ImagePreview item={item} />;
  if (item.isEmbed) return <EmbedPreview item={item} />;
  if (item.kind === "audio") return <AudioPreview item={item} />;
  return <VideoPreview item={item} />;
}

/** The file's own link, then one through our server after calling `retry`, for when the browser can't load it. */
function useRetry(url: string | undefined) {
  const [failed, setFailed] = useState(false);
  return { url: failed && url ? viaProxy(url) : url, retry: () => setFailed(true) };
}

function ImagePreview({ item }: { item: MediaItem }) {
  const { url, retry } = useRetry(item.preview);
  const style = { "--ratio": item.width / item.height };
  return <img class="preview" style={style} src={url} alt="Image from the post" onError={retry} />;
}

function AudioPreview({ item }: { item: MediaItem }) {
  const sound = useRetry(item.preview);
  const cover = useRetry(item.poster);
  return (
    <div class="preview sound" style={{ "--ratio": 1 }}>
      {cover.url && <img src={cover.url} alt="" onError={cover.retry} />}
      <audio controls preload="none" src={sound.url} onError={sound.retry} />
    </div>
  );
}

function VideoPreview({ item }: { item: MediaItem }) {
  const video = useRetry(item.preview);
  const poster = useRetry(item.poster);
  const [wasPlaying, setWasPlaying] = useState(false);
  const style = { "--ratio": item.width / item.height };
  const isGif = item.kind === "gif";

  // Videos don't tell when their poster fails to load, but images do.
  useEffect(() => {
    if (!item.poster) return;
    const image = new Image();
    image.onerror = poster.retry;
    image.src = item.poster;
    return () => (image.onerror = null);
  }, [item.poster]);

  return (
    // `muted` must come before `src`, or Safari refuses to autoplay.
    <video
      class="preview"
      style={style}
      muted={isGif}
      autoplay={isGif || wasPlaying}
      loop={isGif}
      controls={!isGif}
      playsInline
      poster={poster.url}
      preload={isGif ? "auto" : item.poster ? "none" : "metadata"}
      src={video.url}
      onError={(event) => {
        // A new link stops the video, so a press on Play has to be remembered.
        setWasPlaying(!event.currentTarget.paused);
        video.retry();
      }}
    />
  );
}

/** Shows only the cover until it's clicked, because embedded players are slow to load. */
function EmbedPreview({ item }: { item: MediaItem }) {
  const [playing, setPlaying] = useState(false);
  const poster = useRetry(item.poster);
  const style = { "--ratio": item.width / item.height };
  if (playing) {
    return (
      <iframe
        class="preview"
        style={style}
        src={`${item.preview}?autoplay=1`}
        title="Preview"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        // YouTube's player refuses to run without knowing which site it's on.
        referrerpolicy="strict-origin-when-cross-origin"
      />
    );
  }
  return (
    <button type="button" class="preview cover" style={style} aria-label="Play preview" onClick={() => setPlaying(true)}>
      <img src={poster.url} alt="" onError={poster.retry} />
      <Icon svg={playArrow} />
    </button>
  );
}

interface OptionButtonProps extends Pick<MediaPanelProps, "disabled" | "onSave"> {
  option: MediaOption;
}

function OptionButton({ option, disabled, onSave }: OptionButtonProps) {
  const size = useFileSize(option);
  if (option.delivery.type === "open") {
    return (
      <a class="button option" href={option.delivery.url} target="_blank" rel="noreferrer" title="Open in a new tab">
        <b>{option.label}</b>
        <span>
          {size && formatSize(size)}
          <Icon svg={openInNew} />
        </span>
      </a>
    );
  }
  return (
    <button type="button" class="button option" disabled={disabled} onClick={() => onSave(option)}>
      <b>{option.label}</b>
      <span>{[option.kbps && `${option.kbps} kbps`, size && formatSize(size)].filter(Boolean).join(" · ")}</span>
    </button>
  );
}
