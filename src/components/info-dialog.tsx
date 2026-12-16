import close from "@material-symbols/svg-400/sharp/close.svg?raw";
import info from "@material-symbols/svg-400/sharp/info.svg?raw";
import { useRef, useState } from "preact/hooks";
import { PLATFORMS } from "../../shared/platforms";
import type { Capabilities, Platform } from "../../shared/types";
import { getCapabilities } from "../lib/api";
import { describeSupport } from "../lib/support";
import { BrandIcon } from "./brand-icon";
import { Icon } from "./icon";

const NAMES: Record<Platform, string> = {
  ...PLATFORMS,
  youtube: "YouTube, YT Music",
  "youtube-comment": "YT comments with GIFs",
};

/** The header's info button, and the dialog it opens. */
export function InfoDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [server, setServer] = useState<Capabilities | null>(null);

  async function open() {
    dialog.current?.showModal();
    const answer = await getCapabilities();
    if (answer) setServer(answer);
  }

  return (
    <>
      <button type="button" class="button square" aria-label="About" title="About" aria-haspopup="dialog" onClick={open}>
        <Icon svg={info} />
      </button>
      <dialog
        ref={dialog}
        class="dialog"
        aria-labelledby="info-title"
        // The content covers the whole dialog, so only clicks around it land on the dialog itself.
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      >
        <div class="header">
          <h2 id="info-title">About STools</h2>
          <button
            type="button"
            class="button square"
            aria-label="Close"
            title="Close"
            onClick={() => dialog.current?.close()}
          >
            <Icon svg={close} />
          </button>
        </div>
        <div class="dialog-body">
          <p>Save images, videos, GIFs, and audio from social media posts. Paste a link to a post and pick what to save.</p>
          <ul class="platforms">
            {(Object.keys(NAMES) as Platform[]).map((platform) => {
              const { note, isOff } = describeSupport(platform, server);
              return (
                <li key={platform} class={isOff ? "off" : undefined}>
                  <span aria-hidden="true">
                    <BrandIcon brand={platform} />
                  </span>
                  <span class="name">{NAMES[platform]}</span>
                  {note && <span class="note">{note}</span>}
                </li>
              );
            })}
          </ul>
        </div>
      </dialog>
    </>
  );
}
