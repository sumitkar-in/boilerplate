import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  MoneyInput,
  SearchableSelect,
  useAsyncData,
} from "@boilerplate/ui-common";
import {
  listStockItems,
  listWarehouses,
  type StockReturnItem,
} from "../../api/documents";

export type FormStockItem = StockReturnItem & { key: number };

let nextStockKey = 1;
const blankStockItem = (): FormStockItem => ({
  key: nextStockKey++,
  itemId: "",
  warehouseId: "",
  quantity: "1",
});

type Props = {
  /** "in" for sales returns (receive back into warehouse), "out" for purchase returns (issue to vendor). */
  direction: "in" | "out";
  items: FormStockItem[];
  currency: string;
  onChange: (items: FormStockItem[]) => void;
};

/** Optional item-level stock return section shown on Sales Return and Purchase Return forms. */
export function StockReturnEditor({
  direction,
  items,
  currency,
  onChange,
}: Props) {
  const { t } = useTranslation();
  const isIn = direction === "in";
  const load = useCallback(async () => {
    const [stockItems, warehouses] = await Promise.all([
      listStockItems().catch(() => []),
      listWarehouses().catch(() => []),
    ]);
    return { stockItems, warehouses };
  }, []);
  const { data } = useAsyncData(load, t("accounting.loadFailed"));

  const itemOptions = (data?.stockItems ?? []).map((i) => ({
    value: i.id,
    label: `${i.sku} ${i.name}`,
  }));
  const warehouseOptions = (data?.warehouses ?? []).map((w) => ({
    value: w.id,
    label: w.code ? `${w.code} ${w.name}` : w.name,
  }));

  if (itemOptions.length === 0 && items.length === 0) return null;

  const update = (key: number, patch: Partial<FormStockItem>) =>
    onChange(
      items.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );

  const remove = (key: number) =>
    onChange(items.filter((row) => row.key !== key));

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border p-3">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-sm font-medium">
            {t(
              isIn
                ? "accounting.documents.stockReturnTitle"
                : "accounting.documents.purchaseStockReturnTitle",
            )}
          </h3>
          <p className="text-xs text-muted-foreground">
            {t(
              isIn
                ? "accounting.documents.stockReturnHint"
                : "accounting.documents.purchaseStockReturnHint",
            )}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onChange([...items, blankStockItem()])}
        >
          {t("accounting.documents.addStockItem")}
        </Button>
      </div>

      {items.map((row) => (
        <div
          key={row.key}
          className="grid grid-cols-1 items-end gap-3 md:grid-cols-12"
        >
          <div className="md:col-span-4">
            <SearchableSelect
              label={t("accounting.documents.stockItem")}
              value={row.itemId}
              options={itemOptions}
              placeholder={t("accounting.documents.selectItem")}
              searchPlaceholder={t("accounting.documents.search")}
              onValueChange={(value) => update(row.key, { itemId: value })}
            />
          </div>
          <div className="md:col-span-3">
            <SearchableSelect
              label={t("accounting.documents.stockWarehouse")}
              value={row.warehouseId}
              options={warehouseOptions}
              placeholder={t("accounting.documents.selectWarehouse")}
              searchPlaceholder={t("accounting.documents.search")}
              onValueChange={(value) => update(row.key, { warehouseId: value })}
            />
          </div>
          <div className="md:col-span-2">
            <Input
              label={t("accounting.documents.stockQuantity")}
              value={row.quantity}
              onChange={(e) => update(row.key, { quantity: e.target.value })}
            />
          </div>
          {isIn && (
            <div className="md:col-span-2">
              <MoneyInput
                label={t("accounting.documents.stockUnitCost")}
                currency={currency}
                value={row.unitCostMinor ?? "0"}
                onChange={(minor) =>
                  update(row.key, {
                    unitCostMinor:
                      minor && BigInt(minor) > 0n ? minor : undefined,
                  })
                }
              />
            </div>
          )}
          <div className="md:col-span-1">
            <Button
              size="sm"
              variant="outline"
              aria-label={t("accounting.documents.removeItem")}
              onClick={() => remove(row.key)}
            >
              ×
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
