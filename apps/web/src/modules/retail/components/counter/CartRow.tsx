import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  MoneyDisplay,
  MoneyInput,
  SearchableSelect,
} from "@boilerplate/ui-common";
import { LotPicker } from "../../../../core/components/lots/LotPicker";
import { isSingleUnit, type ItemTracking } from "../../../../core/lots";
import type { BillTaxLine } from "../../api/retail";
import type { CartLine } from "./cart";

type Props = {
  line: CartLine;
  currency: string;
  warehouseId: string;
  taxOptions: Array<{ value: string; label: string }>;
  taxLines: BillTaxLine[];
  /** The line's amount after discount, as the server worked it out. */
  amountMinor?: string;
  onEdit: (patch: Partial<CartLine>) => void;
  onRemove: () => void;
};

/** One line of the bill: quantity, price, discount, tax code and, when tracked, the lot. */
export function CartRow(p: Props) {
  const { t } = useTranslation();
  const l = p.line;
  return (
    <div className="flex flex-col gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-soft)] p-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-medium">{l.name}</div>
          <div className="text-xs opacity-70">{l.sku}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
          {p.amountMinor !== undefined && (
            <MoneyDisplay minorUnits={p.amountMinor} currency={p.currency} />
          )}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 shrink-0 px-0! [&_svg]:shrink-0"
            aria-label={t("retail.remove")}
            onClick={p.onRemove}
          >
            <Trash2 size={15} />
          </Button>
        </div>
      </div>
      {/* Columns follow the width of this card, not of the window: the POS panel is narrow on a wide screen. */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(10rem,100%),1fr))] items-end gap-2 *:min-w-0">
        <Input
          label={t("retail.counter.quantity")}
          value={l.quantity}
          inputMode="decimal"
          disabled={isSingleUnit((l.tracking ?? "none") as ItemTracking)}
          onChange={(e) => p.onEdit({ quantity: e.target.value })}
        />
        <MoneyInput
          label={t("retail.counter.price")}
          currency={p.currency}
          value={l.unitPriceMinor}
          onChange={(unitPriceMinor) =>
            p.onEdit({ unitPriceMinor, autoPrice: false })
          }
        />
        <MoneyInput
          label={t("retail.discount")}
          currency={p.currency}
          value={l.discountMinor ?? "0"}
          onChange={(discountMinor) => p.onEdit({ discountMinor })}
        />
        <SearchableSelect
          label={t("retail.counter.tax")}
          value={l.taxCodeId}
          options={p.taxOptions}
          onValueChange={(taxCodeId) => p.onEdit({ taxCodeId })}
        />
      </div>
      {l.tracking && l.tracking !== "none" && (
        <div className="max-w-sm">
          <LotPicker
            itemId={l.itemId}
            warehouseId={p.warehouseId}
            value={l.lotId ?? ""}
            onChange={(lotId, lot) =>
              p.onEdit({
                lotId,
                ...(lot?.salePriceMinor
                  ? { unitPriceMinor: lot.salePriceMinor, autoPrice: false }
                  : {}),
              })
            }
          />
        </div>
      )}
      {p.taxLines.length > 0 && (
        <div className="flex flex-wrap gap-3 text-xs text-[var(--text-muted)]">
          {p.taxLines.map((tl, i) => (
            <span
              key={`${tl.component}-${i}`}
              className="inline-flex items-center gap-1"
            >
              <span>
                {tl.label || tl.component} (
                {(tl.rateBp / 100).toFixed(tl.rateBp % 100 === 0 ? 0 : 2)}%):
              </span>
              <MoneyDisplay minorUnits={tl.amountMinor} currency={p.currency} />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
