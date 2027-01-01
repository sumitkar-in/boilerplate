import { useCallback, useRef } from "react";
import { useAction } from "./useAction";

/** Loads something and hands it over, unless a newer load has begun since. Failures of old loads are not shown. */
export function useLatest() {
  const run = useAction();
  const newest = useRef(0);
  return useCallback(
    async <T>(load: () => Promise<T>, show: (result: T) => void) => {
      const mine = ++newest.current;
      await run(async () => {
        try {
          const result = await load();
          if (mine === newest.current) show(result);
        } catch (err) {
          if (mine === newest.current) throw err;
        }
      });
    },
    [run],
  );
}
