import { useTranslation } from "react-i18next";
import { Plus, Trash2 } from "lucide-react";
import {
  Button,
  Input,
  SearchableSelect,
  useAsyncData,
} from "@boilerplate/ui-common";
import { items } from "../api/masters";

export type TransferRow = { itemId: string; quantity: string };

/** The item and quantity rows of a transfer. */
export function TransferRows({
  rows,
  onChange,
}: {
  rows: TransferRow[];
  onChange: (rows: TransferRow[]) => void;
}) {
  const { t } = useTranslation();
  const { data: itemList } = useAsyncData(items.all, t("inventory.loadFailed"));
  const stocked = [
    { value: "", label: t("inventory.none") },
    ...(itemList ?? [])
      .filter((i) => i.isStocked)
      .map((i) => ({ value: i.id, label: `${i.sku} ${i.name}` })),
  ];
  const edit = (n: number, patch: Partial<TransferRow>) =>
    onChange(rows.map((r, i) => (i === n ? { ...r, ...patch } : r)));
  return (
    <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
      {rows.map((r, n) => (
        <div
          key={n}
          className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_120px_auto] items-end gap-2"
        >
          <SearchableSelect
            label={n === 0 ? t("inventory.name") : undefined}
            value={r.itemId}
            options={stocked}
            onValueChange={(itemId) => edit(n, { itemId })}
          />
          <Input
            label={n === 0 ? t("inventory.stock.quantity") : undefined}
            value={r.quantity}
            inputMode="decimal"
            onChange={(e) => edit(n, { quantity: e.target.value })}
          />
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("inventory.documents.removeLine")}
            disabled={rows.length === 1}
            onClick={() => onChange(rows.filter((_, i) => i !== n))}
            className="h-[36px]"
          >
            <Trash2 size={14} aria-hidden="true" />
          </Button>
        </div>
      ))}
      <div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange([...rows, { itemId: "", quantity: "" }])}
        >
          <Plus size={14} aria-hidden="true" />
          {t("inventory.documents.addLine")}
        </Button>
      </div>
    </div>
  );
}
