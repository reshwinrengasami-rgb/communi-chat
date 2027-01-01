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
import type { Gif } from "@/lib/giphy";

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

function GifDialog({ close }: { close: () => void }) {
  const { channel } = useChannelStateContext();
  const [query, setQuery] = useState("");
  const [gifs, setGifs] = useState<Gif[] | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/gifs?q=${encodeURIComponent(query.trim())}`, {
          signal: controller.signal,
        });
        const result = (await response.json()) as { gifs?: Gif[]; error?: string };
        if (!response.ok || !result.gifs) throw new Error(result.error ?? "Could not load GIFs.");
        setGifs(result.gifs);
      } catch (cause) {
        if (controller.signal.aborted) return;
        console.error("Unable to load GIFs", cause);
        setGifs([]);
        setError(cause instanceof Error ? cause.message : "Could not load GIFs.");
      }
    }, query.trim() ? 500 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  async function send(gif: Gif) {
    setSending(true);
    setError("");
    try {
      await channel.sendMessage({
        text: "",
        attachments: [{
          type: "giphy",
          title: gif.title,
          title_link: gif.pageUrl || undefined,
          image_url: gif.url,
          thumb_url: gif.url,
        }],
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
        type="search"
        aria-label="Search GIFs"
        autoFocus
        className="w-full rounded border border-slate-300 bg-white p-2 text-base"
        value={query}
        maxLength={50}
        placeholder="Search, for example hello"
        onChange={(event) => {
          setQuery(event.target.value);
          setGifs(null);
          setError("");
        }}
      />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="min-h-40 flex-1 overflow-y-auto">
        {gifs === null && <p className="py-6 text-center text-sm text-slate-600">Loading GIFs…</p>}
        {gifs?.length === 0 && !error && (
          <p className="py-6 text-center text-sm text-slate-600">No GIFs found. Try different words.</p>
        )}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {gifs?.map((gif) => (
            <button
              key={gif.id}
              type="button"
              aria-label={`Send ${gif.title}`}
              disabled={sending}
              onClick={() => void send(gif)}
              className="aspect-square overflow-hidden rounded-lg bg-slate-200 hover:ring-2 hover:ring-emerald-600 disabled:opacity-50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={gif.previewUrl} alt="" loading="lazy" className="size-full object-cover" />
            </button>
          ))}
        </div>
      </div>
      <p className="text-right text-xs text-slate-500">{sending ? "Sending…" : "Powered by GIPHY"}</p>
    </div>
  );
}

/** The GIF entry in the message box's + menu. */
export const gifAction: AttachmentSelectorAction = {
  ActionButton: GifMenuButton,
  ModalContent: GifDialog,
  type: "gif",
};
