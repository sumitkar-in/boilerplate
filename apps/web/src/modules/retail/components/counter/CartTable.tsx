import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Button,
  EmptyState,
  Input,
  MoneyDisplay,
  MoneyInput,
  SearchableSelect,
} from "@boilerplate/ui-common";
import { availableLots, type AvailableLot } from "../../../inventory/api/lots";
import type { Ref } from "../../api/refs";
import type { BillTaxLine } from "../../api/retail";
import type { CartLine } from "./cart";

type Props = {
  cart: CartLine[];
  currency: string;
  warehouseId: string;
  taxCodes: Ref[];
  taxLines?: BillTaxLine[];
  onChange: (cart: CartLine[]) => void;
};

/** The lines of the bill: quantity, price, lot (when tracked) and tax code are edited in place. */
export function CartTable({
  cart,
  currency,
  warehouseId,
  taxCodes,
  taxLines = [],
  onChange,
}: Props) {
  const { t } = useTranslation();
  const [lotsByItem, setLotsByItem] = useState<Record<string, AvailableLot[]>>(
    {},
  );
  const edit = (key: string, patch: Partial<CartLine>) =>
    onChange(cart.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const trackedIds = Array.from(
    new Set(
      cart
        .filter((l) => l.tracking && l.tracking !== "none")
        .map((l) => l.itemId),
    ),
  ).sort();
  const trackedKey = `${warehouseId}:${trackedIds.join(",")}`;

  useEffect(() => {
    if (!warehouseId || trackedIds.length === 0) return;
    let cancelled = false;
    void Promise.all(
      trackedIds.map((id) =>
        availableLots(id, warehouseId)
          .then((list) => [id, list] as const)
          .catch(() => [id, [] as AvailableLot[]] as const),
      ),
    ).then((entries) => {
      if (!cancelled) setLotsByItem(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackedKey]);

  if (cart.length === 0)
    return <EmptyState title={t("retail.counter.emptyCart")} />;
  const tax = [
    { value: "", label: t("retail.counter.noTax") },
    ...taxCodes.map((c) => ({
      value: c.id,
      label: c.ratePercent != null ? `${c.name} (${c.ratePercent}%)` : c.name,
    })),
  ];
  return (
    <div className="flex flex-col gap-2 [&_.ui-field]:mb-0!">
      {cart.map((l, idx) => {
        const isTracked = Boolean(l.tracking && l.tracking !== "none");
        const itemLots = lotsByItem[l.itemId] ?? [];
        const lineTaxes = taxLines.filter((tl) => tl.itemNo === idx + 1);
        return (
          <div
            key={l.key}
            className="flex flex-col gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-soft)] p-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-medium">{l.name}</div>
                <div className="text-xs opacity-70">{l.sku}</div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 shrink-0 p-0"
                aria-label={t("retail.remove")}
                onClick={() => onChange(cart.filter((x) => x.key !== l.key))}
              >
                <Trash2 size={15} />
              </Button>
            </div>
            <div className="grid grid-cols-[5rem_1fr_1fr] items-end gap-2">
              <Input
                label={t("retail.counter.quantity")}
                value={l.quantity}
                inputMode="decimal"
                onChange={(e) => edit(l.key, { quantity: e.target.value })}
              />
              <MoneyInput
                label={t("retail.counter.price")}
                currency={currency}
                value={l.unitPriceMinor}
                onChange={(v) => edit(l.key, { unitPriceMinor: v })}
              />
              <SearchableSelect
                label={t("retail.counter.tax")}
                value={l.taxCodeId}
                options={tax}
                onValueChange={(taxCodeId) => edit(l.key, { taxCodeId })}
              />
            </div>
            {isTracked && (
              <div className="max-w-sm">
                <SearchableSelect
                  label={t("inventory.lots.lotNo")}
                  value={l.lotId ?? ""}
                  options={[
                    { value: "", label: t("retail.choose") },
                    ...itemLots.map((lot) => ({
                      value: lot.id,
                      label: `${lot.lotNo}${lot.expiryDate ? ` · exp ${lot.expiryDate}` : ""} (${lot.qtyOnHand})`,
                    })),
                  ]}
                  onValueChange={(lotId) => {
                    const picked = itemLots.find((x) => x.id === lotId);
                    edit(l.key, {
                      lotId,
                      ...(picked?.salePriceMinor
                        ? { unitPriceMinor: picked.salePriceMinor }
                        : {}),
                    });
                  }}
                />
              </div>
            )}
            {lineTaxes.length > 0 && (
              <div className="flex flex-wrap gap-3 text-xs text-[var(--text-muted)]">
                {lineTaxes.map((tl, i) => (
                  <span
                    key={`${tl.component}-${i}`}
                    className="inline-flex items-center gap-1"
                  >
                    <span>
                      {tl.label || tl.component} (
                      {(tl.rateBp / 100).toFixed(tl.rateBp % 100 === 0 ? 0 : 2)}
                      %):
                    </span>
                    <MoneyDisplay
                      minorUnits={tl.amountMinor}
                      currency={currency}
                    />
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
