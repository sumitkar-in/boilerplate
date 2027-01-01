import { useRef, useState } from "react";

/**
 * Shows a whole-value edit at once and saves it in the background, one save at a time. A second edit builds on the
 * first rather than on what the server last sent, and replaces it if it has not been sent yet.
 */
export function useDraftSave<T>(
  stored: T,
  save: (value: T) => Promise<unknown>,
) {
  const [draft, setDraft] = useState<{ value: T } | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const newest = useRef(0);
  const change = (value: T) => {
    const mine = ++newest.current;
    setDraft({ value });
    queue.current = queue.current.then(async () => {
      if (mine !== newest.current) return;
      try {
        await save(value);
      } finally {
        // Saved or refused, what the server holds is shown again.
        if (mine === newest.current) setDraft(null);
      }
    });
  };
  return [draft ? draft.value : stored, change] as const;
}
