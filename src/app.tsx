import close from "@material-symbols/svg-400/sharp/close.svg?raw";
import contentPaste from "@material-symbols/svg-400/sharp/content_paste.svg?raw";
import search from "@material-symbols/svg-400/sharp/search.svg?raw";
import { useRef, useState } from "preact/hooks";
import { NOT_A_POST, parsePostUrl } from "../shared/post-url";
import type { Delivery, MediaItem, MediaOption, Post } from "../shared/types";
import logo from "./assets/logo.webp";
import { Header } from "./components/header";
import { Icon } from "./components/icon";
import { EmptyPanel, MediaPanel } from "./components/media-panel";
import { StatusBar, type Status } from "./components/status-bar";
import { resolvePost } from "./lib/api";
import { createFile, saveFile } from "./lib/download";
import { BlockedError } from "./lib/fetch-media";
import { describeAudio, fileName } from "./lib/format";

export function App() {
  const [link, setLink] = useState("");
  const [post, setPost] = useState<Post | null>(null);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<Status | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const lookup = useRef<AbortController>(null);
  const save = useRef<AbortController>(null);

  function changeLink(value: string) {
    lookup.current?.abort();
    setLink(value);
    setPost(null);
    setLooking(false);
    setError("");
  }

  function clearLink() {
    changeLink("");
    input.current?.focus();
  }

  async function find(value: string) {
    changeLink(value);
    if (!parsePostUrl(value)) {
      setError(NOT_A_POST);
      return;
    }

    const controller = new AbortController();
    lookup.current = controller;
    setLooking(true);
    try {
      const result = await resolvePost(value, controller.signal);
      if (!controller.signal.aborted) setPost(result);
    } catch (reason) {
      if (!controller.signal.aborted) setError(messageOf(reason));
    } finally {
      if (!controller.signal.aborted) setLooking(false);
    }
  }

  /** A pasted post link needs no button press. */
  function handlePaste(event: ClipboardEvent) {
    const field = event.currentTarget as HTMLInputElement;
    const text = event.clipboardData?.getData("text").trim() ?? "";
    const replacesAll =
      field.selectionEnd! - field.selectionStart! === field.value.length;
    if (!replacesAll || !parsePostUrl(text)) return;
    event.preventDefault();
    void find(text);
  }

  async function pasteLink() {
    let text: string;
    try {
      text = (await navigator.clipboard.readText()).trim();
    } catch {
      // Blocked by the browser, or the page isn't on HTTPS.
      setError(
        "Couldn’t read the clipboard. Paste the link into the field instead.",
      );
      input.current?.focus();
      return;
    }
    if (text) void find(text);
    else setError("The clipboard has no text. Copy a link to a post first.");
  }

  async function saveOption(item: MediaItem, option: MediaOption) {
    if (!post) return;
    const controller = new AbortController();
    save.current = controller;
    setError("");
    setSaving({ text: `Saving ${option.label}…`, progress: 0 });
    try {
      const audioInfo = {
        ...describeAudio(post, item, parsePostUrl(link)?.url),
        cover: item.poster,
        hasSquareCover: item.kind === "audio",
      };
      const file = await createFile(option, audioInfo, controller.signal, setSaving);
      const isLink = typeof file === "string";
      const name = fileName(post, item, option, isLink ? undefined : file.type);
      saveFile(file, name);
      // With a link, the browser's own download is only starting now.
      setSaving({ text: `${isLink ? "Downloading" : "Saved"} ${name}` });
      setTimeout(() => save.current === controller && setSaving(null), 2500);
    } catch (reason) {
      setSaving(null);
      if (controller.signal.aborted) return;
      if (!(reason instanceof BlockedError)) {
        setError(messageOf(reason));
        return;
      }
      const { host } = new URL(reason.url);
      const hasLink = item.options.some(({ delivery }) => delivery.type === "open" || isFileFrom(host, delivery));
      setError(hasLink ? `${reason.message} Or open the file in a new tab and save it from there.` : reason.message);
      // Another post may have been found in the meantime.
      setPost((current) => (current === post ? withLinks(post, host) : current));
    }
  }

  const busy = saving?.progress !== undefined;
  const status: Status | null = error
    ? { text: error, isError: true }
    : (saving ?? (looking ? { text: "Looking for media…" } : null));

  return (
    <>
      <Header />
      <main>
        <img class="logo" src={logo} width="246" height="300" alt="" />
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void find(link);
          }}
        >
          <label class="field">
            <span class="input-box">
              <input
                ref={input}
                type="text"
                inputMode="url"
                enterkeyhint="go"
                aria-label="Post link"
                placeholder="Paste a link to a post"
                autocomplete="off"
                autocapitalize="off"
                spellcheck={false}
                autofocus
                value={link}
                onInput={(event) => changeLink(event.currentTarget.value)}
                onPaste={handlePaste}
              />
            </span>
            {link && (
              <button
                type="button"
                class="clear"
                aria-label="Clear link"
                title="Clear link"
                onClick={clearLink}
              >
                <Icon svg={close} />
              </button>
            )}
          </label>
          {/* Phones show the icon, larger screens the word. */}
          {link ? (
            <button key="find" class="button action" aria-label="Get it" disabled={looking}>
              <span class="word">Get it</span>
              <Icon svg={search} />
            </button>
          ) : (
            <button key="paste" type="button" class="button action" aria-label="Paste" onClick={pasteLink}>
              <span class="word">Paste</span>
              <Icon svg={contentPaste} />
            </button>
          )}
        </form>
        <StatusBar
          status={status}
          onCancel={busy ? () => save.current?.abort() : undefined}
        />
        {post?.items.length === 0 && (
          <EmptyPanel
            platform={post.platform}
            author={post.author}
            text={post.text}
          />
        )}
        {post?.items.map((item, index) => (
          <MediaPanel
            key={item.preview}
            item={item}
            platform={post.platform}
            author={post.author}
            text={index === 0 ? post.text : item.kind === "audio" ? soundName(item) : ""}
            position={
              post.items.length > 1
                ? `${index + 1} of ${post.items.length}`
                : ""
            }
            disabled={busy}
            onSave={(option) => void saveOption(item, option)}
          />
        ))}
      </main>
    </>
  );
}

/** Browsers block files inside pages, but not in a tab of their own. So buttons for that site's files become links. */
function withLinks(post: Post, host: string): Post {
  const toLink = (option: MediaOption): MediaOption =>
    isFileFrom(host, option.delivery) ? { ...option, delivery: { type: "open", url: option.delivery.url } } : option;
  return { ...post, items: post.items.map((item) => ({ ...item, options: item.options.map(toLink) })) };
}

/** Whether it's a whole file from that site, so it can be opened as it is. */
function isFileFrom(host: string, delivery: Delivery): delivery is Extract<Delivery, { type: "direct" }> {
  return delivery.type === "direct" && new URL(delivery.url, location.href).host === host;
}

/** For the sound of a photo post, which isn't described by the post's text. */
function soundName({ tags }: MediaItem): string {
  return [tags?.title, tags?.artist].filter(Boolean).join(" – ");
}

function messageOf(reason: unknown): string {
  return reason instanceof Error
    ? reason.message
    : "Something went wrong. Try again.";
}
