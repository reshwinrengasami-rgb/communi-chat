"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  SOLO_PLAYER_ID, createSoloGame, gameSnapshot, movePlayer, startGame, throwSnowball,
  tickGame, updateSoloBots, type SnowballGameState, type SnowballSnapshot,
} from "@/lib/snowball-game.mjs";

export function SnowballGame() {
  const gameRef = useRef<SnowballGameState | null>(null);
  const [state, setState] = useState<SnowballSnapshot | null>(null);
  const keys = useRef(new Set<string>());

  const move = useCallback((x: number, y: number) => {
    if (gameRef.current) movePlayer(gameRef.current, SOLO_PLAYER_ID, { x, y });
  }, []);

  useEffect(() => {
    const game = createSoloGame();
    gameRef.current = game;
    let lastTick = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      updateSoloBots(game, now);
      tickGame(game, now - lastTick, now);
      lastTick = now;
      setState(gameSnapshot(game));
    }, 50);
    return () => {
      window.clearInterval(timer);
      gameRef.current = null;
    };
  }, []);

  useEffect(() => {
    const keyDirections: Record<string, string> = {
      ArrowUp: "up", w: "up", ArrowDown: "down", s: "down",
      ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right",
    };
    const update = () => move(Number(keys.current.has("right")) - Number(keys.current.has("left")),
      Number(keys.current.has("down")) - Number(keys.current.has("up")));
    const handleKey = (event: KeyboardEvent, pressed: boolean) => {
      const target = event.target;
      if (pressed && target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const direction = keyDirections[event.key];
      if (!direction) return;
      event.preventDefault();
      if (pressed) keys.current.add(direction);
      else keys.current.delete(direction);
      update();
    };
    const down = (event: KeyboardEvent) => handleKey(event, true);
    const up = (event: KeyboardEvent) => handleKey(event, false);
    const clear = () => { keys.current.clear(); move(0, 0); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      clear();
    };
  }, [move]);

  const inRound = Boolean(state?.active);
  const bestScore = Math.max(0, ...(state?.players.map((player) => player.score) ?? []));
  const winners = state?.players.filter((player) => player.score === bestScore).map((player) => player.name) ?? [];
  return (
    <section aria-label="Snowball game" className="flex min-h-0 min-w-0 flex-[2] flex-col gap-2 overflow-auto border-t border-white/10 bg-[#102338] p-3 lg:border-l lg:border-t-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Snowball arena</h2>
          <p className="text-xs text-slate-300">Play against bots. Move with arrows or WASD; tap the arena or press Enter to throw.</p>
        </div>
        <button type="button" disabled={!state || inRound}
          onClick={() => {
            if (!gameRef.current) return;
            startGame(gameRef.current, Date.now());
            setState(gameSnapshot(gameRef.current));
          }}
          className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-medium disabled:opacity-40">Start 90-second round</button>
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-slate-200">
        {state?.players.map((player) => <span key={player.id}>{player.name}: {player.score}</span>)}
      </div>
      {state?.active && <p className="text-xs text-slate-200">Time remaining: {state.secondsRemaining}s</p>}
      {state?.startedAt && !state.active && winners.length > 0 && <p className="text-xs text-slate-200">Round finished. {winners.length > 1 ? "Tied" : "Winner"}: {winners.join(", ")}.</p>}
      <div role="application" aria-label="Snowball arena. Tap to throw." tabIndex={0}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          const self = state?.players.find((player) => player.id === SOLO_PLAYER_ID);
          if (!self) return;
          const target = state?.players.filter((player) => player.id !== SOLO_PLAYER_ID)
            .sort((a, b) => Math.hypot(a.x - self.x, a.y - self.y) - Math.hypot(b.x - self.x, b.y - self.y))[0];
          if (target && gameRef.current) throwSnowball(gameRef.current, SOLO_PLAYER_ID, target, Date.now());
        }}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          if (gameRef.current) throwSnowball(gameRef.current, SOLO_PLAYER_ID, {
            x: (event.clientX - rect.left) / rect.width * 1000,
            y: (event.clientY - rect.top) / rect.height * 600,
          }, Date.now());
        }}
        className="relative min-h-40 flex-1 overflow-hidden rounded-xl border border-sky-200/30 bg-sky-100 touch-manipulation">
        {state?.players.map((player) => <div key={player.id} title={player.name}
          className={`absolute grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-sm ${player.id === SOLO_PLAYER_ID ? "bg-emerald-700" : "bg-red-700"}`}
          style={{ left: `${player.x / 10}%`, top: `${player.y / 6}%` }}>
          🧣<span className="absolute top-full whitespace-nowrap rounded bg-slate-900 px-1 text-[10px] text-white">{player.name}</span>
        </div>)}
        {state?.snowballs.map((ball) => <div key={ball.id} aria-hidden="true"
          className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow"
          style={{ left: `${ball.x / 10}%`, top: `${ball.y / 6}%` }} />)}
      </div>
      <div aria-label="Movement controls" className="flex justify-center gap-2">
        {([{ label: "Left", x: -1, y: 0 }, { label: "Up", x: 0, y: -1 }, { label: "Down", x: 0, y: 1 }, { label: "Right", x: 1, y: 0 }] as const).map((direction) =>
          <button key={direction.label} type="button" aria-label={`Move ${direction.label.toLowerCase()}`}
            onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); move(direction.x, direction.y); }}
            onPointerUp={() => move(0, 0)} onPointerCancel={() => move(0, 0)}
            className="touch-none rounded-lg bg-white/10 px-3 py-2 text-xs">{direction.label}</button>)}
      </div>
      <p className="text-xs text-slate-400">This is a solo game against four bots. Your game runs in this browser; scores reset each round.</p>
    </section>
  );
}
