"use client";

import { useRef, useState, type FormEvent } from "react";
import { MoreVertical, Pin, Search, X } from "lucide-react";
import type { MessageResponse } from "stream-chat";
import { useChannelActionContext, useChannelStateContext } from "stream-chat-react";
import { useClickAway } from "@/lib/use-click-away";

export function ConversationTools() {
  const { channel } = useChannelStateContext();
  const { jumpToMessage } = useChannelActionContext();
  const [mode, setMode] = useState<"search" | "pins" | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [messages, setMessages] = useState<MessageResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const requestId = useRef(0);
  const menuRef = useClickAway(menuOpen || mode !== null, () => {
    requestId.current += 1;
    setMenuOpen(false);
    setMode(null);
  });

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!query.trim()) return;
    const request = ++requestId.current;
    setLoading(true);
    setError("");
    setSearched(false);
    try {
      const response = await channel.search(query.trim(), { limit: 25 });
      if (request !== requestId.current) return;
      setMessages(response.results.map((result) => result.message));
      setSearched(true);
    } catch (cause) {
      console.error("Unable to search conversation", cause);
      if (request === requestId.current) {
        setError("Could not search this conversation. Check your connection and permissions.");
      }
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }

  async function openPins() {
    const request = ++requestId.current;
    setMode("pins");
    setMessages([]);
    setSearched(false);
    setLoading(true);
    setError("");
    try {
      const response = await channel.getPinnedMessages({ limit: 25 });
      if (request !== requestId.current) return;
      setMessages(response.messages);
      setSearched(true);
    } catch (cause) {
      console.error("Unable to load pinned messages", cause);
      if (request === requestId.current) {
        setError("Could not load pinned messages. Check your connection and permissions.");
      }
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }

  async function openMessage(messageId: string) {
    setError("");
    try {
      await jumpToMessage(messageId);
      setMode(null);
    } catch (cause) {
      console.error("Unable to open message", cause);
      setError("Could not open this message. Please try again.");
    }
  }

  return (
    <div ref={menuRef} className="relative flex items-center">
      <button
        type="button"
        aria-label="More options for this chat"
        title="Search and pinned messages"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => {
          setMode(null);
          setMenuOpen((open) => !open);
        }}
        className="grid size-10 place-items-center rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-white"
      >
        <MoreVertical size={22} />
      </button>
      {menuOpen && (
      <div role="menu" className="absolute right-0 top-full z-40 mt-2 w-52 rounded-xl border border-white/10 bg-[#171821] p-1.5 shadow-xl">
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          setMenuOpen(false);
          requestId.current += 1;
          setMode("search");
          setLoading(false);
          setMessages([]);
          setSearched(false);
          setError("");
        }}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-slate-200 hover:bg-white/[0.06]"
      >
        <Search size={18} />
        Search messages
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          setMenuOpen(false);
          void openPins();
        }}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-slate-200 hover:bg-white/[0.06]"
      >
        <Pin size={18} />
        Pinned messages
      </button>
      </div>
      )}
      {mode && (
        <section
          aria-label={mode === "search" ? "Search messages" : "Pinned messages"}
          className="absolute right-0 top-full z-40 mt-2 w-[min(22rem,90vw)] rounded-xl border border-white/10 bg-[#171821] p-4 shadow-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{mode === "search" ? "Search messages" : "Pinned messages"}</h2>
            <button type="button" aria-label="Close" onClick={() => {
              requestId.current += 1;
              setMode(null);
            }}><X size={18} /></button>
          </div>
          {mode === "search" && (
            <form onSubmit={(event) => void search(event)} className="mt-3 flex gap-2">
              <input
                aria-label="Search this conversation"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm"
              />
              <button disabled={loading || !query.trim()} className="rounded-lg bg-emerald-600 px-3 text-sm disabled:opacity-40">Search</button>
            </form>
          )}
          {loading && <p className="mt-3 text-xs text-slate-400">Loading…</p>}
          {error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}
          {!loading && searched && messages.length === 0 && <p className="mt-3 text-xs text-slate-400">No messages found.</p>}
          <ul className="mt-3 max-h-72 overflow-y-auto">
            {messages.map((message) => (
              <li key={message.id}>
                <button type="button" onClick={() => void openMessage(message.id)} className="w-full rounded-lg px-2 py-2 text-left hover:bg-white/[0.06]">
                  <span className="block text-xs text-slate-400">{message.user?.name ?? "Unknown user"}</span>
                  <span className="block break-words text-sm">{message.text || "Attachment or message without text"}</span>
                </button>
              </li>
            ))}
          </ul>
          {searched && messages.length === 25 && <p className="mt-2 text-xs text-slate-400">Showing the first 25 results.</p>}
        </section>
      )}
    </div>
  );
}
