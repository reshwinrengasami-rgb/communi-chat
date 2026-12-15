"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useChatContext } from "stream-chat-react";
import { isSantaView, type SantaView, type Wish } from "@/lib/secret-santa";

function blankWishes(): Wish[] {
  return Array.from({ length: 5 }, () => ({ text: "", image: "" }));
}

async function prepareImage(file: File): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) {
    throw new Error("Choose a PNG, JPEG or WebP under 8 MB.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot prepare images.");
    for (const size of [400, 280, 180]) {
      const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL("image/jpeg", 0.65);
      if (image.length <= Math.ceil(64 * 1024 / 3) * 4 + 22) return image;
    }
    throw new Error("The picture could not be made small enough.");
  } finally {
    bitmap.close();
  }
}

export function SecretSantaPanel({ channelId }: { channelId: string }) {
  const { channel } = useChatContext();
  const [exchange, setExchange] = useState<SantaView | null | undefined>();
  const [editing, setEditing] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [wishes, setWishes] = useState<Wish[]>(blankWishes);
  const [busy, setBusy] = useState(false);
  const [imagesLoading, setImagesLoading] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const requestId = useRef(0);
  const mutating = useRef(false);
  const imageVersions = useRef([0, 0, 0, 0, 0]);
  const endpoint = `/api/secret-santa/${encodeURIComponent(channelId)}`;

  useEffect(() => {
    let active = true;
    async function refresh() {
      if (mutating.current) return;
      const request = ++requestId.current;
      try {
        const response = await fetch(endpoint, { cache: "no-store" });
        const data: unknown = await response.json();
        if (!response.ok || !data || typeof data !== "object" || !("exchange" in data) ||
            (data.exchange !== null && !isSantaView(data.exchange))) {
          throw new Error("Could not load the exchange. Check your connection and group membership.");
        }
        if (active && request === requestId.current) setExchange(data.exchange);
      } catch (cause) {
        console.error("Could not load Secret Santa", cause);
        if (active && request === requestId.current) setError(cause instanceof Error ? cause.message : "Could not load the exchange.");
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 10000);
    return () => { active = false; window.clearInterval(timer); };
  }, [endpoint, refreshVersion]);

  async function action(body: Record<string, unknown>) {
    if (busy) return null;
    mutating.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    const request = ++requestId.current;
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data: unknown = await response.json();
      if (!response.ok) {
        throw new Error(data && typeof data === "object" && "error" in data && typeof data.error === "string"
          ? data.error : "Could not update the exchange.");
      }
      if (!data || typeof data !== "object" || !("exchange" in data) || !isSantaView(data.exchange)) {
        throw new Error("The exchange returned an invalid response.");
      }
      if (request === requestId.current) setExchange(data.exchange);
      return data.exchange;
    } catch (cause) {
      console.error("Could not update Secret Santa", cause);
      setError(cause instanceof Error ? cause.message : "Could not update the exchange.");
      return null;
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  }

  async function chooseImage(index: number, file: File | undefined) {
    if (!file) return;
    const version = ++imageVersions.current[index];
    setImagesLoading((count) => count + 1);
    setError("");
    try {
      const image = await prepareImage(file);
      if (imageVersions.current[index] === version) {
        setWishes((current) => current.map((wish, i) => i === index ? { ...wish, image } : wish));
      }
    } catch (cause) {
      console.error("Could not prepare wish picture", cause);
      setError(cause instanceof Error ? cause.message : "Could not prepare the picture.");
    } finally {
      setImagesLoading((count) => count - 1);
    }
  }

  function edit() {
    setFirstName(exchange?.own?.firstName ?? "");
    setLastName(exchange?.own?.lastName ?? "");
    setWishes(exchange?.own?.wishes.map((wish) => ({ ...wish })) ?? blankWishes());
    setEditing(true);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await action({ action: "join", participant: { firstName, lastName, wishes } });
    if (result) { setEditing(false); setNotice("You joined the exchange."); }
  }

  async function announce() {
    if (!window.confirm("Announce all participant names in this group? This does not reveal who gives each gift.")) return;
    const result = await action({ action: "announce" });
    if (!result) return;
    try {
      if (!channel) throw new Error("No active conversation.");
      await channel.sendMessage({ text: `🎅 Secret Santa gifts are for: ${result.announcedNames.join(", ")}!` });
      setNotice("Names were announced in the group.");
    } catch (cause) {
      console.error("Could not post Secret Santa announcement", cause);
      setError("Names are visible in Secret Santa, but could not be posted to chat. Please post them manually.");
    }
  }

  return (
    <section aria-label="Secret Santa" className="min-h-0 min-w-0 flex-[2] overflow-y-auto border-t border-white/10 bg-[#21151c] p-4 lg:border-l lg:border-t-0">
      <h2 className="text-sm font-semibold">🎁 Secret Santa</h2>
      <p className="mt-1 text-xs text-slate-400">Join with five wishes. After the draw, only you see your recipient and their list. Buy one gift and bring it to the meetup.</p>
      {error && <p role="alert" className="mt-3 text-xs text-rose-300">{error} <button type="button" className="underline" onClick={() => { setError(""); setRefreshVersion((version) => version + 1); }}>Refresh</button></p>}
      {notice && <p role="status" className="mt-3 text-xs text-emerald-300">{notice}</p>}
      {exchange === undefined && <p className="mt-4 text-xs text-slate-400">Loading exchange…</p>}
      {exchange === null && <button type="button" disabled={busy} onClick={() => void action({ action: "create" })}
        className="mt-4 rounded-lg bg-emerald-700 px-3 py-2 text-sm disabled:opacity-40">Start an exchange</button>}
      {exchange && <>
        <p className="mt-3 text-xs text-slate-300">{exchange.count}/20 joined · {exchange.drawn ? "Names drawn" : "Joining open"}</p>
        {!exchange.drawn && !editing && <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={edit} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs">{exchange.own ? "Edit my wishes" : "Join exchange"}</button>
          {exchange.own && <button type="button" disabled={busy} onClick={() => void action({ action: "leave" })}
            className="rounded-lg border border-white/20 px-3 py-2 text-xs disabled:opacity-40">Leave exchange</button>}
        </div>}
        {editing && !exchange.drawn && <form onSubmit={(event) => void save(event)} className="mt-3 space-y-3">
          <div className="flex gap-2">
            <input aria-label="First name" required maxLength={80} value={firstName} onChange={(event) => setFirstName(event.target.value)} placeholder="First name" className="min-w-0 flex-1 rounded-lg bg-black/30 p-2 text-sm" />
            <input aria-label="Last name" required maxLength={80} value={lastName} onChange={(event) => setLastName(event.target.value)} placeholder="Last name" className="min-w-0 flex-1 rounded-lg bg-black/30 p-2 text-sm" />
          </div>
          {wishes.map((wish, index) => <div key={index} className="rounded-lg border border-white/10 p-2">
            <input aria-label={`Wish ${index + 1}`} required maxLength={150} value={wish.text}
              onChange={(event) => setWishes((current) => current.map((item, i) => i === index ? { ...item, text: event.target.value } : item))}
              placeholder={`Wish ${index + 1}`} className="w-full rounded-lg bg-black/30 p-2 text-sm" />
            <label className="mt-2 block text-xs text-slate-300">Optional picture
              <input aria-label={`Picture for wish ${index + 1}`} type="file" accept="image/png,image/jpeg,image/webp"
                onChange={(event) => void chooseImage(index, event.target.files?.[0])} className="mt-1 block w-full text-xs" />
            </label>
            {wish.image && <div className="mt-2 flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={wish.image} alt={`Wish ${index + 1}`} className="size-14 rounded object-cover" />
              <button type="button" onClick={() => { imageVersions.current[index]++; setWishes((current) => current.map((item, i) => i === index ? { ...item, image: "" } : item)); }} className="text-xs underline">Remove picture</button>
            </div>}
          </div>)}
          <div className="flex gap-2">
            <button disabled={busy || imagesLoading > 0} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs disabled:opacity-40">Save wishes</button>
            <button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-white/20 px-3 py-2 text-xs">Cancel</button>
          </div>
        </form>}
        {exchange.organizer && !exchange.drawn && <div className="mt-4 rounded-lg border border-white/10 p-3">
          <h3 className="text-xs font-semibold">Organizer</h3>
          <ul className="mt-2 space-y-1">
            {exchange.participants.map((person) => <li key={person.id} className="flex items-center justify-between gap-2 text-xs">
              <span>{person.firstName} {person.lastName}</span>
              <button type="button" disabled={busy} onClick={() => {
                if (window.confirm(`Remove ${person.firstName} ${person.lastName} from the exchange?`)) void action({ action: "remove", userId: person.id });
              }} className="text-rose-300 underline disabled:opacity-40">Remove</button>
            </li>)}
          </ul>
          <button type="button" disabled={busy || exchange.count < 2}
            onClick={() => { if (window.confirm("Draw names now? Joining and editing will close.")) void action({ action: "draw" }); }}
            className="mt-3 rounded-lg bg-red-800 px-3 py-2 text-xs disabled:opacity-40">Draw names</button>
        </div>}
        {exchange.drawn && !exchange.own && <p className="mt-4 text-xs text-slate-400">You didn&apos;t join before the draw.</p>}
        {exchange.recipient && <div className="mt-4 rounded-lg border border-emerald-300/20 p-3">
          <h3 className="text-sm font-semibold">Your recipient: {exchange.recipient.firstName} {exchange.recipient.lastName}</h3>
          <p className="mt-1 text-xs text-slate-400">Only you can see this assignment. Choose one gift.</p>
          <ol className="mt-3 list-inside list-decimal space-y-3">
            {exchange.recipient.wishes.map((wish, index) => <li key={index} className="text-sm">
              {wish.text}
              {wish.image && <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={wish.image} alt={`Wish ${index + 1}`} className="mt-1 max-h-32 rounded object-contain" />
              </>}
            </li>)}
          </ol>
        </div>}
        {exchange.organizer && exchange.drawn && !exchange.announced && <button type="button" disabled={busy} onClick={() => void announce()}
          className="mt-4 rounded-lg bg-red-800 px-3 py-2 text-xs disabled:opacity-40">Announce recipient names</button>}
        {exchange.announced && <p className="mt-4 text-sm">🎅 Gifts are for: {exchange.announcedNames.join(", ")}!</p>}
      </>}
    </section>
  );
}
