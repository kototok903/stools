import hideImage from "@material-symbols/svg-400/sharp/hide_image.svg?raw";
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

interface OptionButtonProps extends Pick<MediaPanelProps, "disabled" | "onSave"> {
  option: MediaOption;
}

function OptionButton({ option, disabled, onSave }: OptionButtonProps) {
  const size = useFileSize(option);
  return (
    <button type="button" class="button option" disabled={disabled} onClick={() => onSave(option)}>
      <b>{option.label}</b>
      <span>{size && formatSize(size)}</span>
    </button>
  );
}
