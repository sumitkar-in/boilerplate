import { useEffect, useRef } from "react";

/** A scanner types faster than a person: keys closer together than this belong to one code. */
const KEY_GAP_MS = 50;
const SHORTEST_CODE = 3;

/** Catches a keyboard-wedge scan made while no field has the focus. */
export function useScanner(onCode: (code: string) => void) {
  const latest = useRef(onCode);
  useEffect(() => {
    latest.current = onCode;
  }, [onCode]);

  useEffect(() => {
    let buffer = "";
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable=true]"))
        return;
      if (e.timeStamp - last > KEY_GAP_MS) buffer = "";
      last = e.timeStamp;
      if (e.key === "Enter") {
        if (buffer.length >= SHORTEST_CODE) {
          e.preventDefault();
          latest.current(buffer);
        }
        buffer = "";
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey)
        buffer += e.key;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
