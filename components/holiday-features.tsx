"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { useChannelStateContext } from "stream-chat-react";
import { holidayForDate, type Holiday } from "@/lib/holiday";

function subscribeToHoliday(callback: () => void) {
  const timer = window.setInterval(callback, 60000);
  window.addEventListener("focus", callback);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", callback);
  };
}

function getHoliday(): Holiday {
  return holidayForDate(new Date());
}

export function useHoliday(): Holiday | "loading" {
  return useSyncExternalStore(subscribeToHoliday, getHoliday, () => "loading" as const);
}

export function SantaLink() {
  const holiday = useHoliday();
  if (holiday !== "christmas") return null;
  return (
    <Link href="/santa" className="mb-3 flex items-center gap-3 rounded-xl border border-red-300/20 bg-red-950/30 px-3 py-3 text-sm text-white transition hover:bg-red-900/40">
      <span aria-hidden="true" className="text-xl">🎅</span>
      <span><span className="block font-semibold">Chat with Santa</span><span className="block text-xs text-slate-400">Your private Christmas chat</span></span>
    </Link>
  );
}

export function FireworksBackground() {
  if (useHoliday() !== "new-year") return null;
  return <div aria-hidden="true" className="new-year-fireworks"><span>🎆</span><span>🎇</span><span>✨</span></div>;
}

export function FireworksButton() {
  const holiday = useHoliday();
  const { channel } = useChannelStateContext();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (holiday !== "new-year") return null;

  async function send() {
    setBusy(true);
    setError("");
    try {
      await channel.sendMessage({ text: "🎆 Happy New Year! 🎇" });
    } catch (cause) {
      console.error("Could not send fireworks", cause);
      setError("Could not send fireworks. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => void send()} disabled={busy} aria-label="Send New Year fireworks" title="Send fireworks"
        className="mb-1 rounded-lg p-2 text-amber-300 hover:bg-white/10 disabled:opacity-40">
        <Sparkles size={20} />
      </button>
      {error && <div role="alert" className="absolute bottom-20 right-4 z-20 rounded-lg bg-slate-800 p-4 text-sm text-white">
        {error} <button type="button" onClick={() => setError("")} className="underline">Dismiss</button>
      </div>}
    </>
  );
}
