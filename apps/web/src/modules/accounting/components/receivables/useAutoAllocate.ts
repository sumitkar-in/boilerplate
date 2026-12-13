import { formatMoney } from "@boilerplate/contracts";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";
import { autoAllocate, type Settlement } from "../../api/receivables";
import { settlementKey } from "./settlementColumns";

/** Auto-allocates one settlement; a retry of the same settlement reuses its idempotency key. */
export function useAutoAllocate(onDone: () => Promise<unknown> | void) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const attempt = useRef<{ id: string; key: string } | null>(null);
  return async function run(s: Settlement) {
    const id = settlementKey(s);
    if (attempt.current?.id !== id) {
      attempt.current = { id, key: `auto-${crypto.randomUUID()}` };
    }
    try {
      const res = await autoAllocate({
        settlementVoucherId: s.voucherId,
        settlementLineNo: s.lineNo,
        idempotencyKey: attempt.current.key,
      });
      showToast(
        t("accounting.settlements.autoDone", {
          count: res.allocations.length,
          remainder: formatMoney(res.remainderMinor ?? "0", s.currency),
        }),
        "success",
      );
      attempt.current = null;
      await onDone();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.settlements.autoFailed"),
        "error",
      );
    }
  };
}
