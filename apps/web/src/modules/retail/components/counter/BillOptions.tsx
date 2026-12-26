import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Input,
  MoneyInput,
  Select,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { listSeries } from "../../api/billing";
import { itemRefs } from "../../api/refs";
import { getBill } from "../../api/retail";
import { SalespersonSelect } from "./SalespersonSelect";
import { HeldBills } from "./HeldBills";
import { restoreCart } from "./restore";
import type { useCounter } from "./useCounter";

type Props = {
  counter: ReturnType<typeof useCounter>;
  currency: string;
};

/** Bill discount, coupon, numbering series, held bills, and loading a bill that is being reissued. */
export function BillOptions({ counter, currency }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { data: series } = useAsyncData(listSeries, t("retail.failed"));
  const [params, setParams] = useSearchParams();
  const reissue = params.get("reissue");
  const { extras, setExtras, setCart, setPartyId, setInclusive } = counter;

  useEffect(() => {
    if (!reissue) return;
    Promise.all([getBill(reissue), itemRefs()])
      .then(([bill, items]) => {
        setCart(
          restoreCart(
            bill.lines.map((l) => ({
              ...l,
              lotId: l.lotId ?? undefined,
              taxCodeId: l.taxCodeId,
            })),
            items,
          ),
        );
        setPartyId(bill.partyId ?? "");
        setInclusive(bill.priceInclusive);
        // A coupon on the old bill comes back as a plain discount: its use is already counted.
        setExtras((e) => ({
          ...e,
          // Points come back with the old bill, so they are spent again, not kept as a plain discount.
          billDiscountMinor: (
            BigInt(bill.billDiscountMinor) - BigInt(bill.redeemedMinor)
          ).toString(),
          redeemPoints: bill.redeemedPoints ? String(bill.redeemedPoints) : "",
          replacesBillId: bill.id,
        }));
        setParams({}, { replace: true });
      })
      .catch(() => showToast(t("retail.failed"), "error"));
  }, [
    reissue,
    setCart,
    setPartyId,
    setInclusive,
    setExtras,
    setParams,
    showToast,
    t,
  ]);

  const set = (patch: Partial<typeof extras>) =>
    setExtras({ ...extras, ...patch });
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 [&_.ui-field]:mb-0!">
      {extras.replacesBillId && (
        <p className="text-sm font-medium">{t("retail.billing.replacing")}</p>
      )}
      <MoneyInput
        label={t("retail.billing.billDiscount")}
        currency={currency}
        value={extras.billDiscountMinor}
        onChange={(v) => set({ billDiscountMinor: v })}
      />
      <Input
        label={t("retail.billing.coupon")}
        value={extras.couponCode}
        onChange={(e) => set({ couponCode: e.target.value })}
      />
      {(series ?? []).length > 0 && (
        <Select
          label={t("retail.billing.series")}
          value={extras.seriesId}
          options={[
            { value: "", label: t("retail.billing.defaultSeries") },
            ...(series ?? [])
              .filter((s) => s.isActive)
              .map((s) => ({ value: s.id, label: s.name })),
          ]}
          onChange={(e) => set({ seriesId: e.target.value })}
        />
      )}
      <SalespersonSelect
        value={extras.salespersonId}
        onChange={(salespersonId) => set({ salespersonId })}
      />
      <HeldBills counter={counter} />
    </div>
  );
}
