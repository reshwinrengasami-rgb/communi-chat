"use client";

import { useSyncExternalStore } from "react";
import { useChannelActionContext, useChannelStateContext, useChatContext } from "stream-chat-react";
import { useBackToClose } from "@/lib/use-back-to-close";

const phoneWidth = "(max-width: 767px)";
const popupSelector = ".str-chat__modal--open [role='dialog']";
const emojiButtonSelector = ".str-chat__emoji-picker-button[aria-expanded='true']";

function subscribeToWidth(onChange: () => void) {
  const query = window.matchMedia(phoneWidth);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function subscribeToPage(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ["aria-expanded"] });
  return () => observer.disconnect();
}

/** Lets Back close the open chat, and the chat library's own pop-ups above it. */
export function ChatBackButton() {
  const { channel, setActiveChannel } = useChatContext();
  const isPhone = useSyncExternalStore(subscribeToWidth, () => window.matchMedia(phoneWidth).matches, () => false);
  const popupOpen = useSyncExternalStore(subscribeToPage, () => document.querySelector(popupSelector) !== null, () => false);
  const emojiOpen = useSyncExternalStore(subscribeToPage, () => document.querySelector(emojiButtonSelector) !== null, () => false);

  // On wide screens the chat list stays visible, so there is nothing to go back to.
  useBackToClose(isPhone && Boolean(channel?.id), () => setActiveChannel(undefined));
  useBackToClose(emojiOpen, () => document.querySelector<HTMLElement>(emojiButtonSelector)?.click());
  useBackToClose(popupOpen, () => {
    const popups = document.querySelectorAll(popupSelector);
    popups[popups.length - 1]?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
  return null;
}

/** Lets Back close the replies to a message. */
export function ThreadBackButton() {
  const { thread } = useChannelStateContext();
  const { closeThread } = useChannelActionContext();
  useBackToClose(Boolean(thread), () => closeThread());
  return null;
}
