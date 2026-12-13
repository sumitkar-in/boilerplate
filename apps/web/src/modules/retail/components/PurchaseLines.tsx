import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  MoneyInput,
  SearchableSelect,
  useAsyncData,
} from "@boilerplate/ui-common";
import { itemRefs, taxCodeRefs } from "../api/refs";
import type { PurchaseRow } from "./purchaseRow";
import { blankRow } from "./purchaseRow";
import { useBaseCurrency } from "./useBaseCurrency";

/** The item, quantity, cost and tax rows of a purchase entry. */
export function PurchaseLines({
  rows,
  onChange,
}: {
  rows: PurchaseRow[];
  onChange: (rows: PurchaseRow[]) => void;
}) {
  const { t } = useTranslation();
  const failed = t("retail.failed");
  const currency = useBaseCurrency();
  const { data: items } = useAsyncData(itemRefs, failed);
  const { data: taxCodes } = useAsyncData(taxCodeRefs, failed);
  const edit = (n: number, patch: Partial<PurchaseRow>) =>
    onChange(rows.map((r, i) => (i === n ? { ...r, ...patch } : r)));
  const pick = (
    label: string,
    list: Array<{ id: string; name: string }> | null,
  ) => [
    { value: "", label },
    ...(list ?? []).map((x) => ({ value: x.id, label: x.name })),
  ];
  return (
    <div className="flex flex-col gap-3 [&_.ui-field]:mb-0">
      {rows.map((r, n) => (
        <div
          key={n}
          className="grid grid-cols-1 sm:grid-cols-[2fr_6rem_9rem_1fr_auto] items-end gap-2"
        >
          <SearchableSelect
            label={t("retail.item")}
            value={r.itemId}
            options={pick(
              t("retail.choose"),
              (items ?? []).filter((i) => i.isStocked),
            )}
            onValueChange={(itemId) => {
              const found = (items ?? []).find((i) => i.id === itemId);
              edit(n, {
                itemId,
                ...(found?.purchasePriceMinor &&
                (!r.unitCostMinor || r.unitCostMinor === "0")
                  ? { unitCostMinor: found.purchasePriceMinor }
                  : {}),
              });
            }}
          />
          <Input
            label={t("retail.counter.quantity")}
            value={r.quantity}
            inputMode="decimal"
            onChange={(e) => edit(n, { quantity: e.target.value })}
          />
          <MoneyInput
            label={t("retail.purchases.unitCost")}
            currency={currency}
            value={r.unitCostMinor}
            onChange={(v) => edit(n, { unitCostMinor: v })}
          />
          <SearchableSelect
            label={t("retail.counter.tax")}
            value={r.taxCodeId}
            options={pick(t("retail.counter.noTax"), taxCodes)}
            onValueChange={(taxCodeId) => edit(n, { taxCodeId })}
          />
          <Button
            variant="ghost"
            size="sm"
            className="h-[36px]"
            disabled={rows.length === 1}
            onClick={() => onChange(rows.filter((_, i) => i !== n))}
          >
            {t("retail.remove")}
          </Button>
        </div>
      ))}
      <div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange([...rows, blankRow()])}
        >
          {t("retail.addLine")}
        </Button>
      </div>
    </div>
  );
}
