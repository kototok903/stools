import hideImage from "@material-symbols/svg-400/sharp/hide_image.svg?raw";
import openInNew from "@material-symbols/svg-400/sharp/open_in_new.svg?raw";
import playArrow from "@material-symbols/svg-400/sharp/play_arrow-fill.svg?raw";
import { useState } from "preact/hooks";
import type { MediaItem, MediaOption, Platform } from "../../shared/types";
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
  const style = { "--ratio": item.width / item.height };
  if (item.kind === "image") return <img class="preview" style={style} src={item.preview} alt="Image from the post" />;

  if (item.isEmbed) return <EmbedPreview item={item} />;

  const isGif = item.kind === "gif";
  return (
    // `muted` must come before `src`, or Safari refuses to autoplay.
    <video
      class="preview"
      style={style}
      muted={isGif}
      autoplay={isGif}
      loop={isGif}
      controls={!isGif}
      playsInline
      poster={item.poster}
      preload={isGif ? "auto" : item.poster ? "none" : "metadata"}
      src={item.preview}
    />
  );
}

/** Shows only the cover until it's clicked, because embedded players are slow to load. */
function EmbedPreview({ item }: { item: MediaItem }) {
  const [playing, setPlaying] = useState(false);
  const style = { "--ratio": item.width / item.height };
  if (playing) {
    return (
      <iframe
        class="preview"
        style={style}
        src={`${item.preview}?autoplay=1`}
        title="Video preview"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        // YouTube's player refuses to run without knowing which site it's on.
        referrerpolicy="strict-origin-when-cross-origin"
      />
    );
  }
  return (
    <button type="button" class="preview cover" style={style} aria-label="Play preview" onClick={() => setPlaying(true)}>
      <img src={item.poster} alt="" />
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
      <span>{size && formatSize(size)}</span>
    </button>
  );
}
