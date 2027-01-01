"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import { isNewYearFireworksTime, millisecondsUntilNextFireworksCheck } from "@/lib/holiday";

const fireworks = ["gold", "mint", "pink"];
const sparks = Array.from({ length: 12 }, (_, index) => index);

function subscribeToHoliday(callback: () => void) {
  let timer: number;
  const refresh = () => {
    window.clearTimeout(timer);
    callback();
    timer = window.setTimeout(refresh, millisecondsUntilNextFireworksCheck(new Date()));
  };
  timer = window.setTimeout(refresh, millisecondsUntilNextFireworksCheck(new Date()));
  const interval = window.setInterval(refresh, 60000);
  window.addEventListener("focus", refresh);
  return () => {
    window.clearTimeout(timer);
    window.clearInterval(interval);
    window.removeEventListener("focus", refresh);
  };
}

function getFireworksTime(): boolean {
  return isNewYearFireworksTime(new Date());
}

export function FireworksBackground() {
  const active = useSyncExternalStore(subscribeToHoliday, getFireworksTime, () => false);
  if (!active) return null;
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
