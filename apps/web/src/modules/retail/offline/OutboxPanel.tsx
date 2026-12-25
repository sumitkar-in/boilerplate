import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, MoneyDisplay } from "@boilerplate/ui-common";
import { dropSale, retrySale } from "./outbox";
import { useOutbox } from "./useOutbox";

/** Shown on every retail page while a sale has not reached the server. */
export function OutboxPanel() {
  const { t } = useTranslation();
  const { key, sales } = useOutbox();
  const [discarding, setDiscarding] = useState("");
  if (sales.length === 0) return null;

  return (
    <div
      role="status"
      className="mb-3 flex flex-col gap-2 rounded-lg border border-[var(--border)] p-3 text-sm"
    >
      <p className="font-semibold">
        {t("retail.offline.waiting", { n: sales.length })}
      </p>
      {sales.map((s) => {
        const id = s.body.idempotencyKey;
        return (
          <div key={id} className="flex flex-wrap items-center gap-2">
            <span>{new Date(s.soldAt).toLocaleString()}</span>
            <MoneyDisplay minorUnits={s.totalMinor} currency={s.currency} />
            {s.problem && (
              <>
                <span>
                  {t("retail.offline.attention")}: {s.problem}
                </span>
                <Button size="sm" onClick={() => retrySale(key, id)}>
                  {t("retail.offline.retry")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  // Two clicks: discarding loses the only record of the sale.
                  onClick={() =>
                    discarding === id ? dropSale(key, id) : setDiscarding(id)
                  }
                >
                  {discarding === id
                    ? t("retail.offline.confirmDiscard")
                    : t("retail.offline.discard")}
                </Button>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
