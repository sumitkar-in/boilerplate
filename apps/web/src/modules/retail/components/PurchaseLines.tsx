import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  MoneyInput,
  SearchableSelect,
  useAsyncData,
} from "@boilerplate/ui-common";
import { taxCodeRefs } from "../api/refs";
import { ItemPicker } from "./counter/ItemPicker";
import { rowFor, type PurchaseRow } from "./purchaseRow";
import { useBaseCurrency } from "./useBaseCurrency";

/** Items are added by name, SKU or barcode; each row has quantity, cost, discount and tax. */
export function PurchaseLines({
  rows,
  onChange,
}: {
  rows: PurchaseRow[];
  onChange: (rows: PurchaseRow[]) => void;
}) {
  const { t } = useTranslation();
  const currency = useBaseCurrency();
  const { data: taxCodes } = useAsyncData(taxCodeRefs, t("retail.failed"));
  const edit = (key: string, patch: Partial<PurchaseRow>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const taxOptions = [
    { value: "", label: t("retail.counter.noTax") },
    ...(taxCodes ?? []).map((x) => ({ value: x.id, label: x.name })),
  ];
  return (
    <div className="flex flex-col gap-3 [&_.ui-field]:mb-0!">
      <ItemPicker
        stockedOnly
        onPick={(item) => onChange([...rows, rowFor(item)])}
      />
      {rows.map((r) => (
        <div
          key={r.key}
          className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[2fr_5rem_1fr_1fr_1fr_auto]"
        >
          <div className="min-w-0">
            <div className="truncate font-medium">{r.name}</div>
            <div className="text-xs opacity-70">{r.sku}</div>
          </div>
          <Input
            label={t("retail.counter.quantity")}
            value={r.quantity}
            inputMode="decimal"
            onChange={(e) => edit(r.key, { quantity: e.target.value })}
          />
          <MoneyInput
            label={t("retail.purchases.unitCost")}
            currency={currency}
            value={r.unitCostMinor}
            onChange={(unitCostMinor) => edit(r.key, { unitCostMinor })}
          />
          <MoneyInput
            label={t("retail.discount")}
            currency={currency}
            value={r.discountMinor}
            onChange={(discountMinor) => edit(r.key, { discountMinor })}
          />
          <SearchableSelect
            label={t("retail.counter.tax")}
            value={r.taxCodeId}
            options={taxOptions}
            onValueChange={(taxCodeId) => edit(r.key, { taxCodeId })}
          />
          <Button
            variant="ghost"
            size="sm"
            className="h-[36px]"
            aria-label={t("retail.remove")}
            onClick={() => onChange(rows.filter((x) => x.key !== r.key))}
          >
            <Trash2 size={15} />
          </Button>
        </div>
      ))}
    </div>
  );
}
