import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { MoneyDisplay, useAsyncData } from "@boilerplate/ui-common";
import { getStanding } from "../api/customers";

/** What the chosen customer owes, against their limit. */
export function CustomerStanding({
  partyId,
  currency,
}: {
  partyId: string;
  currency: string;
}) {
  const { t } = useTranslation();
  const load = useCallback(
    async () => (partyId ? await getStanding(partyId) : null),
    [partyId],
  );
  const { data } = useAsyncData(load, t("retail.failed"));
  if (!partyId || !data) return null;
  return (
    <p className="flex flex-wrap gap-3 text-sm text-[var(--text-muted)]">
      <span>
        {t("retail.customers.outstanding")}{" "}
        <MoneyDisplay minorUnits={data.outstandingMinor} currency={currency} />
      </span>
      {data.creditLimitMinor !== null && (
        <span>
          {t("retail.customers.limit")}{" "}
          <MoneyDisplay
            minorUnits={data.creditLimitMinor}
            currency={currency}
          />
        </span>
      )}
      {data.points !== null && (
        <span>
          {t("retail.customers.points")} {data.points}
        </span>
      )}
    </p>
  );
}
