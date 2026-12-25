import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Input, Select, useAsyncData } from "@boilerplate/ui-common";
import { listAddresses } from "../../api/customerExtras";
import { getStanding } from "../../api/customers";
import { CustomerStanding } from "../CustomerStanding";
import type { useCounter } from "./useCounter";

type Props = {
  counter: ReturnType<typeof useCounter>;
  currency: string;
};

/** What the chosen customer owes, where the goods go and the points to spend. */
export function CustomerChoices({ counter, currency }: Props) {
  const { t } = useTranslation();
  const { partyId, extras, setExtras } = counter;
  const load = useCallback(
    async () =>
      partyId
        ? {
            addresses: await listAddresses(partyId),
            standing: await getStanding(partyId),
          }
        : null,
    [partyId],
  );
  const { data } = useAsyncData(load, t("retail.failed"));
  if (!partyId) return null;
  const points = data?.standing.points ?? 0;
  return (
    <div className="flex flex-col gap-2 [&_.ui-field]:mb-0!">
      <CustomerStanding partyId={partyId} currency={currency} />
      {(data?.addresses.length ?? 0) > 0 && (
        <Select
          label={t("retail.customers.shipTo")}
          value={extras.shipToId}
          options={[
            { value: "", label: t("retail.customers.billingAddress") },
            ...(data?.addresses ?? []).map((a) => ({
              value: a.id,
              label: `${a.label}: ${a.address}`,
            })),
          ]}
          onChange={(e) => setExtras({ ...extras, shipToId: e.target.value })}
        />
      )}
      {(points > 0 || extras.redeemPoints) && (
        <Input
          type="number"
          min={0}
          max={points}
          label={t("retail.customers.redeem", { points })}
          value={extras.redeemPoints}
          onChange={(e) =>
            setExtras({ ...extras, redeemPoints: e.target.value })
          }
        />
      )}
    </div>
  );
}
