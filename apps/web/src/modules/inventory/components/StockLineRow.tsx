import { useTranslation } from "react-i18next";
import { Button, Input, Select } from "@boilerplate/ui-common";
import { LotPicker } from "../../../core/components/lots/LotPicker";
import { LotRows } from "../../../core/components/lots/LotRows";
import type { Item, Warehouse } from "../api/masters";
import { isIncoming, type StockLine } from "./stockLine";

type Props = {
  line: StockLine;
  type: string;
  items: Item[];
  houses: Warehouse[];
  canRemove: boolean;
  onChange: (patch: Partial<StockLine>) => void;
  onRemove: () => void;
};

/** One line of a stock document; an item tracked by lot adds its lots (in) or a lot picker (out). */
export function StockLineRow({
  line: l,
  type,
  items,
  houses,
  canRemove,
  onChange,
  onRemove,
}: Props) {
  const { t } = useTranslation();
  const none = { value: "", label: t("inventory.none") };
  const tracked = l.tracking !== "none";
  const incoming = isIncoming(type, l);
  return (
    <div className="mt-3">
      <div className="grid grid-cols-5 items-end gap-2">
        <Select
          label={t("inventory.name")}
          value={l.itemId}
          options={[
            none,
            ...items
              .filter((i) => i.isStocked)
              .map((i) => ({ value: i.id, label: `${i.sku} ${i.name}` })),
          ]}
          onChange={(e) => {
            const item = items.find((i) => i.id === e.target.value);
            onChange({
              itemId: e.target.value,
              tracking: item?.tracking ?? "none",
              hasExpiry: item?.hasExpiry ?? false,
              unitCostMinor: item?.purchasePriceMinor ?? l.unitCostMinor,
              lotId: "",
            });
          }}
        />
        <Select
          label={t("inventory.stock.warehouse")}
          value={l.warehouseId}
          options={[
            none,
            ...houses.map((w) => ({ value: w.id, label: w.name })),
          ]}
          onChange={(e) => onChange({ warehouseId: e.target.value, lotId: "" })}
        />
        {tracked && incoming ? (
          <div />
        ) : (
          <Input
            label={t("inventory.stock.quantity")}
            value={l.quantity}
            inputMode="decimal"
            onChange={(e) => onChange({ quantity: e.target.value })}
          />
        )}
        <Input
          label={t("inventory.documents.unitCost")}
          value={l.unitCostMinor}
          inputMode="numeric"
          onChange={(e) => onChange({ unitCostMinor: e.target.value })}
        />
        <Button
          variant="ghost"
          size="sm"
          disabled={!canRemove}
          onClick={onRemove}
        >
          {t("inventory.documents.removeLine")}
        </Button>
      </div>
      {tracked && incoming && (
        <LotRows
          tracking={l.tracking}
          hasExpiry={l.hasExpiry}
          rows={l.lots}
          onChange={(lots) => onChange({ lots })}
        />
      )}
      {tracked && !incoming && l.itemId && (
        <div className="mt-2 max-w-md">
          <LotPicker
            itemId={l.itemId}
            warehouseId={l.warehouseId}
            value={l.lotId}
            onChange={(lotId) => onChange({ lotId })}
          />
        </div>
      )}
    </div>
  );
}
