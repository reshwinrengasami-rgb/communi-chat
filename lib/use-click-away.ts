import { useEffect, useRef } from "react";
import { useBackToClose } from "@/lib/use-back-to-close";

/**
 * Closes an open menu when the user clicks anywhere outside it, presses Escape or goes back.
 * Put the returned ref on the element that holds both the menu and its button.
 */
export function useClickAway<T extends HTMLElement = HTMLDivElement>(open: boolean, close: () => void) {
  const ref = useRef<T>(null);
  const latestClose = useRef(close);
  useBackToClose(open, close);

  useEffect(() => {
    latestClose.current = close;
  });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) latestClose.current();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") latestClose.current();
    };
    // Capture, so that elements which stop the event do not keep the menu open.
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return ref;
}
