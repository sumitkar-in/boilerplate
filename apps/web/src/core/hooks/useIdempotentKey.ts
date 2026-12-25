import { useState } from "react";
import { createAttemptKeys } from "@boilerplate/contracts";

/**
 * A key for a posting request. The same request (same body) gets the same key on a retry, so a double click or a
 * dropped connection cannot post twice; a changed request gets a fresh key. A screen that stays open after
 * posting calls `done`, so an identical next request is not taken for the last one.
 */
export function useIdempotentKey(prefix: string) {
  const [keyFor] = useState(() => {
    const keys = createAttemptKeys(() => `${prefix}-${crypto.randomUUID()}`);
    return Object.assign((body: unknown) => keys.keyFor(body), {
      done: () => keys.done(),
    });
  });
  return keyFor;
}
