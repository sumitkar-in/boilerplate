import { useCallback, useRef, useState } from "react";

/** Runs one piece of work at a time: a second click while the first is under way does nothing. */
export function useBusy() {
  const underway = useRef(false);
  const [busy, setBusy] = useState(false);
  const once = useCallback(async (work: () => Promise<unknown>) => {
    if (underway.current) return;
    underway.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      underway.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, once };
}
