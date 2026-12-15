import { useRef, useState } from "preact/hooks";
import { parsePostUrl } from "../shared/post-url";
import type { MediaItem, MediaOption, Post } from "../shared/types";
import logo from "./assets/logo.webp";
import { Header } from "./components/header";
import { MediaPanel } from "./components/media-panel";
import { PlatformIcon } from "./components/platform-icon";
import { StatusBar, type Status } from "./components/status-bar";
import { resolvePost } from "./lib/api";
import { createFile, saveFile } from "./lib/download";
import { fileName } from "./lib/format";

export function App() {
  const [link, setLink] = useState("");
  const [post, setPost] = useState<Post | null>(null);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<Status | null>(null);
  const lookup = useRef<AbortController>(null);
  const save = useRef<AbortController>(null);

  const platform = parsePostUrl(link)?.platform;

  function changeLink(value: string) {
    lookup.current?.abort();
    setLink(value);
    setPost(null);
    setLooking(false);
    setError("");
  }

  async function find(value: string) {
    changeLink(value);
    if (!parsePostUrl(value)) {
      setError("That isn’t a link to a post. Paste one from X or Threads.");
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
    const input = event.currentTarget as HTMLInputElement;
    const text = event.clipboardData?.getData("text").trim() ?? "";
    const replacesAll = input.selectionEnd! - input.selectionStart! === input.value.length;
    if (!replacesAll || !parsePostUrl(text)) return;
    event.preventDefault();
    void find(text);
  }

  async function saveOption(item: MediaItem, option: MediaOption) {
    if (!post) return;
    const controller = new AbortController();
    save.current = controller;
    const name = fileName(post, item, option);
    setError("");
    setSaving({ text: `Saving ${option.label}…`, progress: 0 });
    try {
      const file = await createFile(option, controller.signal, setSaving);
      saveFile(file, name);
      setSaving({ text: `Saved ${name}` });
      setTimeout(() => save.current === controller && setSaving(null), 2500);
    } catch (reason) {
      setSaving(null);
      if (!controller.signal.aborted) setError(messageOf(reason));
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
            {platform && <PlatformIcon platform={platform} />}
            <input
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
          </label>
          <button class="button submit" disabled={looking}>
            Get it
          </button>
        </form>
        {post?.items.map((item, index) => (
          <MediaPanel
            key={item.preview}
            item={item}
            author={post.author}
            text={index === 0 ? post.title : ""}
            position={post.items.length > 1 ? `${index + 1} of ${post.items.length}` : ""}
            disabled={busy}
            onSave={(option) => void saveOption(item, option)}
          />
        ))}
      </main>
      <StatusBar status={status} onCancel={busy ? () => save.current?.abort() : undefined} />
    </>
  );
}

function messageOf(reason: unknown): string {
  return reason instanceof Error ? reason.message : "Something went wrong. Try again.";
}
