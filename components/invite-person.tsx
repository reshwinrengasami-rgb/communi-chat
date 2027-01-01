"use client";

import { useState } from "react";
import { Mail, Share2 } from "lucide-react";

/** Shown when an email address has no CommuniChat account yet. */
export function InvitePerson({ email }: { email: string }) {
  const [message, setMessage] = useState("");
  // The Android app cannot open mail links.
  const canEmail = !("AndroidBridge" in window);
  const text = `Join me on CommuniChat: ${window.location.origin}\nSign up with ${email} so I can add you.`;

  async function share() {
    setMessage("");
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setMessage("Invite copied. Paste it into WhatsApp or any message.");
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      console.error("Unable to share the invite", cause);
      setMessage(`Could not share the invite. Send them this link: ${window.location.origin}`);
    }
  }

  const buttonClass =
    "flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white transition hover:bg-emerald-500";
  return (
    <div className="px-2 py-3 text-center">
      <p className="break-words text-sm text-slate-200">{email} isn’t on CommuniChat yet.</p>
      <p className="mt-1 text-xs text-slate-400">
        Invite them. Once they sign up with this email, search again to add them.
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => void share()} className={buttonClass}>
          <Share2 size={16} /> Share invite
        </button>
        {canEmail && (
          <a
            href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Join me on CommuniChat")}&body=${encodeURIComponent(text)}`}
            className={buttonClass}
          >
            <Mail size={16} /> Email invite
          </a>
        )}
      </div>
      {message && <p role="status" className="mt-2 text-xs text-slate-300">{message}</p>}
    </div>
  );
}
