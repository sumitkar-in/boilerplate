import { useRef } from "react";

/**
 * A key for a posting request. The same request (same body) gets the same key on a retry, so a double click or a
 * dropped connection cannot post twice; a changed request gets a fresh key.
 */
export function useIdempotentKey(prefix: string): (body: unknown) => string {
  const last = useRef<{ body: string; key: string } | null>(null);
  return (body) => {
    const text = JSON.stringify(body);
    if (last.current?.body !== text)
      last.current = { body: text, key: `${prefix}-${crypto.randomUUID()}` };
    return last.current.key;
  };
}
