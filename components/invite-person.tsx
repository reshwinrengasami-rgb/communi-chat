"use client";

import { useState } from "react";
import { Copy, Mail, MessageCircle, Share2 } from "lucide-react";

const subject = "Join me on CommuniChat";

/** Opens Gmail with the invite written, after asking which Google account to use. */
function gmailLink(email: string, text: string) {
  const compose = new URL("https://mail.google.com/mail/");
  compose.search = new URLSearchParams({ view: "cm", fs: "1", to: email, su: subject, body: text }).toString();
  const chooser = new URL("https://accounts.google.com/AccountChooser");
  chooser.search = new URLSearchParams({ service: "mail", continue: compose.href }).toString();
  return chooser.href;
}

/** Shown when an email address has no CommuniChat account yet. */
export function InvitePerson({ email }: { email: string }) {
  const [message, setMessage] = useState("");
  // The Android app cannot open links to other apps, so it only copies.
  const androidApp = "AndroidBridge" in window;
  const phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const text = `Join me on CommuniChat: ${window.location.origin}\nSign up with ${email} so I can add you.`;

  async function copy() {
    setMessage("");
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Invite copied. Paste it into WhatsApp or any message.");
    } catch (cause) {
      console.error("Unable to copy the invite", cause);
      setMessage(`Could not copy the invite. Send them this link: ${window.location.origin}`);
    }
  }

  async function share() {
    setMessage("");
    try {
      await navigator.share({ text });
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      console.error("Unable to share the invite", cause);
      await copy();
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
      <div className="mt-3 flex flex-wrap gap-2">
        {!androidApp && !phone && (
          <>
            <a href={gmailLink(email, text)} target="_blank" rel="noopener noreferrer" className={buttonClass}>
              <Mail size={16} /> Gmail
            </a>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(text)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass}
            >
              <MessageCircle size={16} /> WhatsApp
            </a>
          </>
        )}
        {!androidApp && phone && "share" in navigator && (
          <button type="button" onClick={() => void share()} className={buttonClass}>
            <Share2 size={16} /> Share
          </button>
        )}
        <button type="button" onClick={() => void copy()} className={buttonClass}>
          <Copy size={16} /> Copy
        </button>
      </div>
      {message && <p role="status" className="mt-2 text-xs text-slate-300">{message}</p>}
    </div>
  );
}
