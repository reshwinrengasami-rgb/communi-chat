"use client";

import { useState, type FormEvent } from "react";
import { Film } from "lucide-react";
import {
  ContextMenuButton,
  useChannelStateContext,
  useContextMenuContext,
  type AttachmentSelectorAction,
  type AttachmentSelectorActionProps,
} from "stream-chat-react";
import { sendGif } from "@/lib/send-gif";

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
  const { channel, channelConfig } = useChannelStateContext();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const command = channelConfig?.commands?.find(({ name }) => name === "giphy");
    if (!command) {
      setError("GIFs are not enabled for this conversation's channel type in Stream.");
      return;
    }
    if (channel.messageComposer.isCommandDisabled(command)) {
      setError(
        channel.messageComposer.getCommandDisabledReason(command) ??
          "Your role does not have permission to send GIFs in this conversation.",
      );
      return;
    }

    setBusy(true);
    setError("");
    try {
      if (await sendGif(channel, query)) {
        close();
      } else {
        setError("No GIF found. Try different words.");
        setBusy(false);
      }
    } catch (cause) {
      console.error("Unable to send GIF", cause);
      setError("Could not send the GIF. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-3 rounded-xl bg-white p-5 text-slate-900">
      <h2 className="text-lg font-semibold">Send a GIF</h2>
      <label className="text-sm">
        What kind of GIF? Leave empty for a random one.
        <input
          autoFocus
          className="mt-2 w-full rounded border border-slate-300 bg-white p-2 text-base"
          value={query}
          maxLength={120}
          placeholder="For example, happy birthday"
          onChange={(event) => setQuery(event.target.value)}
          disabled={busy}
        />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={close} disabled={busy} className="px-3 py-2">Cancel</button>
        <button type="submit" disabled={busy} className="rounded bg-emerald-700 px-4 py-2 text-white">
          {busy ? "Sending…" : "Send GIF"}
        </button>
      </div>
    </form>
  );
}

/** The GIF entry in the message box's + menu. */
export const gifAction: AttachmentSelectorAction = {
  ActionButton: GifMenuButton,
  ModalContent: GifDialog,
  type: "gif",
};
