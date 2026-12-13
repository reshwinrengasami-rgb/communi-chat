"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Send, Sparkles, Trash2 } from "lucide-react";
import { AppearanceProvider, AppearanceSettings } from "@/components/appearance-settings";
import { useHoliday } from "@/components/holiday-features";
import { isSavedSantaHistory, type SantaMessage } from "@/lib/santa-chat";

export function SantaChat({ userId }: { userId: string }) {
  const holiday = useHoliday();
  if (holiday === "loading") {
    return <main className="grid min-h-[100dvh] place-items-center bg-[#101117] text-white">Checking the calendar…</main>;
  }
  if (holiday !== "christmas") {
    return (
      <main className="grid min-h-[100dvh] place-items-center bg-[#101117] p-6 text-center text-white">
        <div>
          <p className="text-4xl" aria-hidden="true">🎄</p>
          <h1 className="mt-4 text-xl font-semibold">Santa will be back December 1!</h1>
          <p className="mt-2 text-sm text-slate-400">Your saved conversation will be waiting next Christmas.</p>
          <Link href="/" className="mt-5 inline-block text-emerald-300 underline">Back to conversations</Link>
        </div>
      </main>
    );
  }
  return (
    <AppearanceProvider userId={userId}>
      <SantaConversation />
    </AppearanceProvider>
  );
}

function SantaConversation() {
  const [messages, setMessages] = useState<SantaMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [loadVersion, setLoadVersion] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/santa", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Could not load your saved conversation.");
        const data: unknown = await response.json();
        if (!data || typeof data !== "object" || !("messages" in data) || !isSavedSantaHistory(data.messages)) {
          throw new Error("Your saved conversation has an unexpected format.");
        }
        setMessages(data.messages);
        setLoaded(true);
        setError("");
      } catch (cause) {
        if (controller.signal.aborted) return;
        console.error("Could not load Santa conversation", cause);
        setLoaded(false);
        setError(cause instanceof Error ? cause.message : "Could not load your saved conversation.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [loadVersion]);

  function reload() {
    setLoading(true);
    setLoadVersion((current) => current + 1);
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || busy || !loaded) return;
    setMessages((current) => [...current, { role: "user", content }]);
    setDraft("");
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/santa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: content }),
      });
      const data: unknown = await response.json();
      if (!response.ok) {
        if (response.status === 409) setLoaded(false);
        throw new Error(data && typeof data === "object" && "error" in data && typeof data.error === "string"
          ? data.error : "Santa couldn't reply. Please try again.");
      }
      if (!data || typeof data !== "object" || !("messages" in data) || !isSavedSantaHistory(data.messages)) {
        setLoaded(false);
        throw new Error("Could not confirm your saved conversation. Reload and try again.");
      }
      setMessages(data.messages);
    } catch (cause) {
      console.error("Unable to chat with Santa", cause);
      setMessages((current) => current.slice(0, -1));
      setDraft(content);
      setLoaded(false);
      setError(cause instanceof Error ? cause.message : "Santa couldn't reply. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    if (busy || !loaded) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/santa", { method: "DELETE" });
      if (!response.ok) throw new Error("Could not clear your saved conversation.");
      setMessages([]);
    } catch (cause) {
      console.error("Unable to clear Santa conversation", cause);
      setError(cause instanceof Error ? cause.message : "Could not clear your saved conversation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex h-[100dvh] min-h-0 flex-col bg-[#101117] text-white">
      <header className="flex items-center gap-3 border-b border-white/10 bg-[#151620] px-4 py-3 sm:px-6">
        <Link href="/" aria-label="Back to conversations" className="rounded-lg p-2 text-slate-300 hover:bg-white/10">
          <ArrowLeft size={20} />
        </Link>
        <div className="grid size-11 place-items-center rounded-2xl bg-red-800 text-2xl" aria-hidden="true">🎅</div>
        <div className="min-w-0 flex-1">
          <h1 className="font-semibold">Chat with Santa</h1>
          <p className="text-xs text-emerald-300">A little North Pole magic</p>
        </div>
        <button type="button" aria-label="Clear conversation" title="Clear conversation" disabled={busy || !loaded || messages.length === 0}
          onClick={() => void clear()} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 disabled:opacity-40">
          <Trash2 size={19} />
        </button>
        <AppearanceSettings />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto" style={{
        backgroundColor: "var(--communichat-background)",
        backgroundImage: "var(--communichat-photo)",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}>
        <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-8">
          <div className="self-center rounded-2xl border border-red-300/20 bg-[#281b23]/90 px-5 py-4 text-center">
            <Sparkles className="mx-auto mb-2 text-amber-300" size={20} />
            <p className="font-semibold">Welcome to the North Pole!</p>
            <p className="mt-1 text-sm text-slate-300">Say hello, share a Christmas wish, or ask Santa a question.</p>
          </div>
          <p className="text-center text-xs text-slate-400">Your conversation is saved to your account. Please don&apos;t share private information.</p>
          {messages.map((message, index) => (
            <div key={index} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 ${message.role === "assistant" ? "bg-[#29232a] text-white" : ""}`}
                style={message.role === "user" ? { backgroundColor: "var(--communichat-bubble)", color: "var(--communichat-bubble-text)" } : undefined}>
                {message.content}
              </div>
            </div>
          ))}
          {(busy || loading) && (
            <div role="status" className="self-center rounded-xl border border-sky-300/20 bg-[#102338]/95 px-5 py-4 text-center text-sm text-sky-100">
              <span aria-hidden="true" className="mb-2 block text-2xl motion-safe:animate-bounce">❄️</span>
              Santa is getting ready…
            </div>
          )}
        </div>
      </div>
      <form onSubmit={send} className="border-t border-white/10 bg-[#151620] p-4">
        <div className="mx-auto max-w-3xl">
          {error && <p role="alert" className="mb-2 text-sm text-rose-300">{error} {!loaded && <button type="button" onClick={reload} className="underline">Reload conversation</button>}</p>}
          {!loaded && <p className="mb-2 text-xs text-slate-400">You can write a message, but sending is unavailable until your saved conversation loads.</p>}
          <div className="flex gap-2">
            <input aria-label="Message Santa" value={draft} onChange={(event) => setDraft(event.target.value)}
              maxLength={500} disabled={busy} placeholder="Write a message to Santa…"
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-emerald-400" />
            <button type="submit" disabled={busy || !loaded || !draft.trim()} aria-label="Send message"
              className="grid size-12 place-items-center rounded-xl bg-emerald-700 text-white hover:bg-emerald-600 disabled:opacity-40">
              <Send size={19} />
            </button>
          </div>
        </div>
      </form>
    </main>
  );
}
