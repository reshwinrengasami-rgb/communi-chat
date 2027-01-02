import { useEffect, useRef } from "react";

type Layer = { close: () => void };

/** What is open on top of the home screen, in the order it was opened. */
const layers: Layer[] = [];
let listening = false;
let goingBack = false;
let timer: number | undefined;

function historyDepth(): number {
  const depth: unknown = window.history.state?.communichatDepth;
  return typeof depth === "number" ? depth : 0;
}

/** Keeps one browser history entry for each open layer. */
function matchHistory() {
  if (goingBack) return;
  const depth = historyDepth();
  for (let next = depth + 1; next <= layers.length; next++) {
    // Next.js keeps its own data in the state, so that has to stay.
    window.history.pushState({ ...window.history.state, communichatDepth: next }, "");
  }
  if (depth > layers.length) {
    goingBack = true;
    window.history.go(layers.length - depth);
    // In case the browser has nothing to go back to.
    window.setTimeout(() => { goingBack = false; }, 1000);
  }
}

function matchHistorySoon(delay: number) {
  window.clearTimeout(timer);
  timer = window.setTimeout(matchHistory, delay);
}

function onPopState() {
  if (goingBack) {
    goingBack = false;
    matchHistorySoon(0);
    return;
  }
  for (const layer of layers.slice(historyDepth()).reverse()) layer.close();
  // A layer that stays open, such as a call, gets its history entry back.
  matchHistorySoon(200);
}

/**
 * Makes the phone's Back button close what is open, newest first, instead of
 * leaving the app. `close` may ignore the request to stay open.
 */
export function useBackToClose(open: boolean, close: () => void) {
  const latestClose = useRef(close);

  useEffect(() => {
    latestClose.current = close;
  });

  useEffect(() => {
    if (!open) return;
    if (!listening) {
      listening = true;
      window.addEventListener("popstate", onPopState);
    }
    const layer: Layer = { close: () => latestClose.current() };
    layers.push(layer);
    matchHistorySoon(0);
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      matchHistorySoon(0);
    };
  }, [open]);
}
