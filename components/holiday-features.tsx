"use client";

import { useState, useSyncExternalStore, type CSSProperties } from "react";
import { Sparkles } from "lucide-react";
import { useChannelStateContext } from "stream-chat-react";
import { holidayForDate, millisecondsUntilNextLocalMidnight, type Holiday } from "@/lib/holiday";

const fireworks = ["gold", "mint", "pink"];
const sparks = Array.from({ length: 12 }, (_, index) => index);

function subscribeToHoliday(callback: () => void) {
  let midnightTimer: number;
  const checkMidnight = () => {
    callback();
    midnightTimer = window.setTimeout(checkMidnight, millisecondsUntilNextLocalMidnight(new Date()));
  };
  midnightTimer = window.setTimeout(checkMidnight, millisecondsUntilNextLocalMidnight(new Date()));
  const timer = window.setInterval(callback, 60000);
  window.addEventListener("focus", callback);
  return () => {
    window.clearTimeout(midnightTimer);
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

export function FireworksBackground() {
  if (useHoliday() !== "new-year") return null;
  return (
    <div aria-hidden="true" className="new-year-fireworks">
      {fireworks.map((color) => (
        <span key={color} className={`firework-burst firework-burst--${color}`}>
          {sparks.map((spark) => (
            <i key={spark} style={{ "--spark-angle": `${spark * 30}deg` } as CSSProperties} />
          ))}
        </span>
      ))}
    </div>
  );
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
