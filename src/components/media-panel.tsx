import type { MediaItem, MediaOption } from "../../shared/types";
import { formatSize } from "../lib/format";
import { useFileSize } from "../lib/use-file-size";

interface MediaPanelProps {
  item: MediaItem;
  author: string;
  /** The post's own words. */
  text: string;
  /** For example "2 of 3". Empty when the post has a single file. */
  position: string;
  disabled: boolean;
  onSave: (option: MediaOption) => void;
}

export function MediaPanel({ item, author, text, position, disabled, onSave }: MediaPanelProps) {
  const isGif = item.kind === "gif";
  return (
    <section class="panel">
      {/* `muted` must come before `src`, or Safari refuses to autoplay. */}
      <video
        class="preview"
        style={{ "--ratio": item.width / item.height }}
        muted={isGif}
        autoplay={isGif}
        loop={isGif}
        controls={!isGif}
        playsInline
        poster={item.poster}
        preload={isGif ? "auto" : item.poster ? "none" : "metadata"}
        src={item.preview}
      />
      <div class="options">
        <div class="about">
          <h2>@{author}</h2>
          {position && <span class="position">{position}</span>}
          {text && <p>{text}</p>}
        </div>
        {item.options.map((option) => (
          <OptionButton key={option.label} option={option} disabled={disabled} onSave={onSave} />
        ))}
      </div>
    </section>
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
