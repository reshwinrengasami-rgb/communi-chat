"use client";

import { useEffect, useState } from "react";
import { Film } from "lucide-react";
import {
  ContextMenuButton,
  useChannelStateContext,
  useContextMenuContext,
  type AttachmentSelectorAction,
  type AttachmentSelectorActionProps,
} from "stream-chat-react";
import { gifStyles, makeWordGif, readyWords } from "@/lib/word-gif";

function GifIcon() {
  return <Film size={18} aria-hidden="true" />;
}

function GifMenuButton({ openModalForAction }: AttachmentSelectorActionProps) {
  const { closeMenu } = useContextMenuContext();
  return (
    <ContextMenuButton
      className="str-chat__attachment-selector-actions-menu__button"
      Icon={GifIcon}
      onClick={() => {
        openModalForAction("gif");
        closeMenu();
      }}
    >
      GIF
    </ContextMenuButton>
  );
}

type WordGif = { text: string; url: string; file: File };

function GifDialog({ close }: { close: () => void }) {
  const { channel } = useChannelStateContext();
  const [words, setWords] = useState("");
  const [gifs, setGifs] = useState<WordGif[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const text = words.trim();
    const choices = gifStyles.map((style, index) => ({ style, text: text || readyWords[index] }));
    const made: WordGif[] = [];
    let timer = window.setTimeout(makeNext, text ? 300 : 0);

    // One at a time, so typing stays smooth on slower phones.
    function makeNext() {
      const { style, text: gifText } = choices[made.length];
      try {
        const file = new File([makeWordGif(gifText, style)], "communichat.gif", { type: "image/gif" });
        made.push({ text: gifText, url: URL.createObjectURL(file), file });
        setGifs([...made]);
        if (made.length < choices.length) timer = window.setTimeout(makeNext, 0);
      } catch (cause) {
        console.error("Unable to make GIF", cause);
        setError("Could not make the GIFs on this device.");
      }
    }

    return () => {
      window.clearTimeout(timer);
      made.forEach((gif) => URL.revokeObjectURL(gif.url));
    };
  }, [words]);

  async function send(gif: WordGif) {
    setSending(true);
    setError("");
    try {
      const { file: imageUrl } = await channel.sendImage(gif.file);
      await channel.sendMessage({
        text: "",
        attachments: [{ type: "image", image_url: imageUrl, fallback: gif.text }],
      });
      close();
    } catch (cause) {
      console.error("Unable to send GIF", cause);
      setError("Could not send the GIF. Check your connection and try again.");
      setSending(false);
    }
  }

  return (
    <div className="flex max-h-[80dvh] w-[min(28rem,calc(100vw-2rem))] flex-col gap-3 rounded-xl bg-white p-4 text-slate-900">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Choose a GIF</h2>
        <button type="button" onClick={close} disabled={sending} className="px-2 py-1 text-sm">Cancel</button>
      </div>
      <input
        type="text"
        aria-label="Words for your GIF"
        autoFocus
        className="w-full rounded border border-slate-300 bg-white p-2 text-base"
        value={words}
        maxLength={40}
        disabled={sending}
        placeholder="Type your words, for example hello"
        onChange={(event) => {
          setWords(event.target.value);
          setGifs([]);
          setError("");
        }}
      />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="min-h-40 flex-1 overflow-y-auto p-1">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {gifs.map((gif) => (
            <button
              key={gif.url}
              type="button"
              aria-label={`Send ${gif.text}`}
              disabled={sending}
              onClick={() => void send(gif)}
              className="aspect-square overflow-hidden rounded-lg bg-slate-200 hover:ring-2 hover:ring-emerald-600 disabled:opacity-50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={gif.url} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      </div>
      <p className="text-right text-xs text-slate-500">{sending ? "Sending…" : "Tap a GIF to send it"}</p>
    </div>
  );
}

/** The GIF entry in the message box's + menu. */
export const gifAction: AttachmentSelectorAction = {
  ActionButton: GifMenuButton,
  ModalContent: GifDialog,
  type: "gif",
};
