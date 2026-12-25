import { useTranslation } from "react-i18next";
import { Button, useToast } from "@boilerplate/ui-common";
import { askDiscountApproval } from "../../api/retail";
import type { useCounter } from "./useCounter";

/** Shown when the bill's discount is above the cashier's limit; a manager approves from their own login. */
export function DiscountGate({
  counter,
}: {
  counter: ReturnType<typeof useCounter>;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const found = counter.preview?.discount;
  if (!found?.over) return null;

  async function ask() {
    try {
      await askDiscountApproval(counter.draftBody());
      showToast(t("retail.discountLimit.asked"), "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
    }
  }

  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-lg border border-[var(--border)] p-3 text-sm"
    >
      <p>
        {t("retail.discountLimit.over", {
          percent: found.discountBp / 100,
          limit: (found.limitBp ?? 0) / 100,
        })}
      </p>
      <Button variant="outline" size="sm" onClick={() => void ask()}>
        {t("retail.discountLimit.ask")}
      </Button>
    </div>
  );
}
