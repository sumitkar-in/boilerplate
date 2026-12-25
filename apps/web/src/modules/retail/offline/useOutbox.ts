import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useTenant } from "@boilerplate/ui-common";
import {
  outboxKey,
  rawOutbox,
  subscribe,
  syncOutbox,
  type OfflineSale,
} from "./outbox";

const RETRY_MS = 30_000;

/** The sales of this user waiting to be sent, sent when the connection is back. */
export function useOutbox() {
  const { tenantId, user } = useTenant();
  const key = outboxKey(tenantId ?? "", user?.userId ?? "");
  const raw = useSyncExternalStore(subscribe, () => rawOutbox(key));
  const sales = useMemo(() => JSON.parse(raw) as OfflineSale[], [raw]);
  const waiting = sales.some((s) => !s.problem);

  useEffect(() => {
    if (!waiting) return;
    const send = () => void syncOutbox(key);
    send();
    window.addEventListener("online", send);
    const timer = setInterval(send, RETRY_MS);
    return () => {
      window.removeEventListener("online", send);
      clearInterval(timer);
    };
  }, [key, waiting]);

  return { key, sales };
}
