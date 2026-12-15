"use client";

import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react";

type Step = { author: string; kind: "text" | "drawing"; value: string };
type RelayState = {
  phase: "lobby" | "playing" | "reveal";
  players: Array<{ id: string; name: string }>;
  step: number;
  totalSteps: number;
  submitted: boolean;
  submittedCount: number;
  task: "text" | "drawing" | null;
  previous: Step | null;
  secondsRemaining: number;
  chains: Array<{ owner: string; steps: Step[] }>;
  gameId: string;
  notice: string;
  revision: number;
};

class DrawingRequestError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

function isStep(value: unknown): value is Step {
  if (!value || typeof value !== "object" || !("author" in value) || typeof value.author !== "string" ||
      !("kind" in value) || (value.kind !== "text" && value.kind !== "drawing") ||
      !("value" in value) || typeof value.value !== "string") return false;
  return value.kind === "text" || value.value === "" || /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value.value);
}

function isRelayState(value: unknown): value is RelayState {
  if (!value || typeof value !== "object" || !("phase" in value) ||
      (value.phase !== "lobby" && value.phase !== "playing" && value.phase !== "reveal") ||
      !("players" in value) || !Array.isArray(value.players) ||
      !("step" in value) || typeof value.step !== "number" ||
      !("totalSteps" in value) || typeof value.totalSteps !== "number" ||
      !("submitted" in value) || typeof value.submitted !== "boolean" ||
      !("submittedCount" in value) || typeof value.submittedCount !== "number" ||
      !("task" in value) || (value.task !== null && value.task !== "text" && value.task !== "drawing") ||
      !("previous" in value) || (value.previous !== null && !isStep(value.previous)) ||
      !("secondsRemaining" in value) || typeof value.secondsRemaining !== "number" ||
      !("gameId" in value) || typeof value.gameId !== "string" ||
      !("notice" in value) || typeof value.notice !== "string" ||
      !("revision" in value) || typeof value.revision !== "number" ||
      !("chains" in value) || !Array.isArray(value.chains)) return false;
  return value.players.every((player: unknown) => player && typeof player === "object" &&
    "id" in player && typeof player.id === "string" && "name" in player && typeof player.name === "string") &&
    value.chains.every((chain: unknown) => chain && typeof chain === "object" &&
      "owner" in chain && typeof chain.owner === "string" && "steps" in chain &&
      Array.isArray(chain.steps) && chain.steps.every(isStep));
}

function StepContent({ step }: { step: Step | null }) {
  if (!step || !step.value) return <p className="text-sm text-slate-400">No answer was submitted.</p>;
  if (step.kind === "text") return <p className="break-words text-sm">{step.value}</p>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={step.value} alt="A player's drawing" className="max-h-48 max-w-full rounded-lg bg-white object-contain" />
  );
}

function RelayRound({ state, submitAnswer, connected }: {
  state: RelayState;
  submitAnswer: (gameId: string, step: number, value: string) => Promise<void>;
  connected: boolean;
}) {
  const [text, setText] = useState("");
  const [drawn, setDrawn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width * event.currentTarget.width,
      y: (event.clientY - rect.top) / rect.height * event.currentTarget.height,
    };
  }

  function startStroke(event: PointerEvent<HTMLCanvasElement>) {
    if (state.submitted || !connected) return;
    const context = event.currentTarget.getContext("2d");
    if (!context) { setError("Drawing is unavailable in this browser."); return; }
    event.currentTarget.setPointerCapture(event.pointerId);
    const position = point(event);
    context.strokeStyle = "#172033";
    context.lineWidth = 5;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(position.x, position.y);
    context.lineTo(position.x + 0.1, position.y);
    context.stroke();
    drawing.current = true;
    setDrawn(true);
  }

  function moveStroke(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    const position = point(event);
    context.lineTo(position.x, position.y);
    context.stroke();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!connected || busy || state.submitted) return;
    const value = state.task === "drawing" ? canvas.current?.toDataURL("image/png") : text.trim();
    if (!value) { setError("Add your answer first."); return; }
    if (state.task === "drawing" && value.length > Math.ceil(64 * 1024 / 3) * 4 + 22) {
      setError("Drawing is too large. Clear it and try a simpler drawing.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await submitAnswer(state.gameId, state.step, value);
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={(event) => void submit(event)} className="mt-3 space-y-3">
    {state.step > 0 && <div className="rounded-lg border border-white/10 p-3"><StepContent step={state.previous} /></div>}
    {state.submitted ? <p className="text-sm text-slate-300">Waiting for the other players…</p> : <>
      {state.task === "text" ? <>
        <label className="block text-xs text-slate-300">{state.step === 0 ? "Write a phrase for someone to draw" : "Guess what the drawing shows"}
          <input required maxLength={150} value={text} onChange={(event) => setText(event.target.value)}
            className="mt-1 block w-full rounded-lg bg-black/30 p-2 text-sm text-white" />
        </label>
      </> : <>
        <p className="text-xs text-slate-300">Draw the phrase above. Use your mouse or finger.</p>
        <canvas ref={canvas} width={480} height={300} aria-label="Drawing canvas"
          onPointerDown={startStroke} onPointerMove={moveStroke}
          onPointerUp={() => { drawing.current = false; }} onPointerCancel={() => { drawing.current = false; }}
          className="w-full touch-none rounded-lg bg-white" />
        <button type="button" onClick={() => {
          const element = canvas.current;
          element?.getContext("2d")?.clearRect(0, 0, element.width, element.height);
          setDrawn(false);
        }} className="rounded-lg border border-white/20 px-3 py-2 text-xs">Clear drawing</button>
      </>}
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      <button disabled={!connected || busy || (state.task === "drawing" ? !drawn : !text.trim())}
        className="rounded-lg bg-emerald-700 px-3 py-2 text-xs disabled:opacity-40">Submit</button>
    </>}
  </form>;
}

export function DrawingRelay({ channelId }: { channelId: string }) {
  const [state, setState] = useState<RelayState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const requestRef = useRef<((body: Record<string, unknown>) => Promise<void>) | null>(null);
  const sessionRef = useRef<string | null>(null);
  const leaveTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let active = true;
    let joined = false;
    let timer: number | undefined;
    let latestRevision = -1;
    let latestGameId = "";
    let generation = 0;
    window.clearTimeout(leaveTimer.current);
    if (!sessionRef.current) sessionRef.current = crypto.randomUUID();
    const sessionId = sessionRef.current;
    const endpoint = `/api/drawing-relay/${encodeURIComponent(channelId)}`;
    const controller = new AbortController();

    async function request(body: Record<string, unknown>) {
      const requestGeneration = generation;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, sessionId }),
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error(`Could not connect to Drawing Telephone (HTTP ${response.status}).`);
      }
      const data: unknown = await response.json();
      if (!response.ok) {
        const message = data && typeof data === "object" && "error" in data && typeof data.error === "string"
          ? data.error : "Could not update the game.";
        const code = data && typeof data === "object" && "code" in data && typeof data.code === "string" ? data.code : undefined;
        throw new DrawingRequestError(message, code);
      }
      if (data && typeof data === "object" && "unchanged" in data && data.unchanged === true &&
          "revision" in data && typeof data.revision === "number" &&
          "gameId" in data && typeof data.gameId === "string" &&
          "secondsRemaining" in data && typeof data.secondsRemaining === "number") {
        const { revision, gameId, secondsRemaining } = data;
        if (active && requestGeneration === generation && revision === latestRevision && gameId === latestGameId) {
          setState((current) => current && current.revision === revision && current.gameId === gameId
            ? { ...current, secondsRemaining } : current);
        }
        return;
      }
      if (!data || typeof data !== "object" || !("state" in data) || !isRelayState(data.state)) {
        throw new Error("The game returned invalid data.");
      }
      if (active && requestGeneration === generation && data.state.revision >= latestRevision) {
        latestRevision = data.state.revision;
        latestGameId = data.state.gameId;
        setState(data.state);
      }
    }

    requestRef.current = request;
    async function refresh() {
      try {
        await request(joined
          ? { action: "poll", knownRevision: latestRevision, knownGameId: latestGameId }
          : { action: "join" });
        joined = true;
        if (active) { setConnected(true); setError(""); }
      } catch (cause) {
        if (active) {
          if (cause instanceof DrawingRequestError && cause.code === "SESSION_EXPIRED") {
            joined = false;
            latestRevision = -1;
            latestGameId = "";
            generation++;
          }
          console.error("Could not refresh drawing game", cause);
          setConnected(false);
          setError(cause instanceof Error ? cause.message : "Could not connect to the game.");
        }
      } finally {
        if (active) timer = window.setTimeout(() => void refresh(), 5000);
      }
    }
    function leave() {
      void fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "leave", sessionId }),
        keepalive: true,
      }).catch((cause: unknown) => console.error("Could not leave drawing game", cause));
    }
    window.addEventListener("pagehide", leave);
    void refresh();
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", leave);
      requestRef.current = null;
      controller.abort();
      leaveTimer.current = window.setTimeout(leave, 250);
    };
  }, [channelId]);

  async function action(body: Record<string, unknown>) {
    setError("");
    try {
      if (!requestRef.current) throw new Error("The game is not connected.");
      await requestRef.current(body);
    } catch (cause) {
      console.error("Could not update drawing game", cause);
      setError(cause instanceof Error ? cause.message : "Could not update the game.");
    }
  }

  const displayName = (id: string) => state?.players.find((player) => player.id === id)?.name ?? "Player";
  return (
    <section aria-label="Drawing telephone" className="min-h-0 min-w-0 flex-[2] overflow-y-auto border-t border-white/10 bg-[#181a29] p-4 lg:border-l lg:border-t-0">
      <h2 className="text-sm font-semibold">Drawing telephone</h2>
      <p className="mt-1 text-xs text-slate-400">Write, draw, and guess in turns. Everyone reveals the chains at the end.</p>
      {error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}
      {!connected && !error && <p className="mt-3 text-xs text-slate-400">Connecting to the game…</p>}
      {state && <>
        <p className="mt-3 text-xs text-slate-300">Players: {state.players.map((player) => player.name).join(", ")} ({state.players.length}/8)</p>
        {state.notice && <p role="status" className="mt-2 text-xs text-amber-300">{state.notice}</p>}
        {(state.phase === "lobby" || state.phase === "reveal") && <button type="button"
          disabled={!connected || starting || state.players.length < 3} onClick={() => {
            setStarting(true);
            void action({ action: "start" }).finally(() => setStarting(false));
          }}
          className="mt-3 rounded-lg bg-emerald-700 px-3 py-2 text-xs disabled:opacity-40">Start game</button>}
        {state.phase === "lobby" && <p className="mt-2 text-xs text-slate-400">At least three group members need to open the game.</p>}
        {state.phase === "playing" && <>
          <p className="mt-3 text-xs text-slate-300">Round {state.step + 1}/{state.totalSteps} · {state.secondsRemaining}s · {state.submittedCount}/{state.totalSteps} submitted</p>
          <RelayRound key={`${state.gameId}-${state.step}`} state={state} connected={connected}
            submitAnswer={(gameId, step, value) => action({ action: "submit", gameId, step, value })} />
        </>}
        {state.phase === "reveal" && <div className="mt-4 space-y-4">
          <h3 className="font-semibold">The reveal</h3>
          {state.chains.map((chain) => <div key={chain.owner} className="rounded-lg border border-white/10 p-3">
            <p className="mb-2 text-xs text-slate-400">{displayName(chain.owner)}&apos;s chain</p>
            <ol className="space-y-3">
              {chain.steps.map((step, index) => <li key={index}>
                <p className="mb-1 text-xs text-slate-400">{displayName(step.author)} · {step.kind === "text" ? "Phrase" : "Drawing"}</p>
                <StepContent step={step} />
              </li>)}
            </ol>
          </div>)}
        </div>}
      </>}
    </section>
  );
}
