"use client";

import { useState } from "react";
import { useUser } from "@clerk/nextjs";
import { CaseSensitive, X } from "lucide-react";
import { shownUsername } from "@/lib/shown-username";
import { useBackToClose } from "@/lib/use-back-to-close";

export function UsernameCapitals() {
  const { user } = useUser();
  const [open, setOpen] = useState(false);
  if (!user?.username) return null;
  return (
    <>
      <button
        type="button"
        aria-label="Capital letters in my username"
        title="Capital letters in my username"
        onClick={() => setOpen(true)}
        className="grid size-10 place-items-center rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-white"
      >
        <CaseSensitive size={24} />
      </button>
      {open && <CapitalsDialog current={shownUsername(user)} onClose={() => setOpen(false)} />}
    </>
  );
}

function CapitalsDialog({ current, onClose }: { current: string; onClose: () => void }) {
  const { user } = useUser();
  const [name, setName] = useState(current);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useBackToClose(true, () => {
    if (!saving) onClose();
  });

  function toggle(position: number) {
    setName((value) => Array.from(value, (letter, index) => {
      if (index !== position) return letter;
      return letter === letter.toLowerCase() ? letter.toUpperCase() : letter.toLowerCase();
    }).join(""));
  }

  async function save() {
    if (!user) return;
    setSaving(true);
    setError("");
    try {
      await user.update({ unsafeMetadata: { ...user.unsafeMetadata, shownUsername: name } });
      onClose();
    } catch (cause) {
      console.error("Unable to save username capitals", cause);
      setError("Could not save. Check your connection and try again.");
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="capitals-title"
        className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#151620] p-5 text-slate-200 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h2 id="capitals-title" className="text-base font-semibold">My username</h2>
          <button type="button" aria-label="Close" onClick={onClose} disabled={saving}><X size={20} /></button>
        </div>
        <p className="mt-2 text-sm text-slate-400">Tap a letter to make it a capital or small letter.</p>
        <div className="mt-4 flex flex-wrap gap-1">
          {Array.from(name, (letter, index) => (
            <button
              key={index}
              type="button"
              aria-label={`Change letter ${index + 1}, ${letter}`}
              disabled={saving || letter.toLowerCase() === letter.toUpperCase()}
              onClick={() => toggle(index)}
              className="grid h-11 w-9 place-items-center rounded-lg bg-slate-800 text-xl text-white hover:bg-slate-700 disabled:opacity-50"
            >
              {letter}
            </button>
          ))}
        </div>
        <p className="mt-4 break-words text-sm">Friends will see: <strong className="text-base">{name}</strong></p>
        {error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}
        <button
          type="button"
          disabled={saving}
          onClick={() => void save()}
          className="mt-5 w-full rounded-lg bg-emerald-600 p-2 text-sm text-white disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </section>
    </div>
  );
}
