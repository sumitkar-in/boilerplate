import { Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, Input } from "@boilerplate/ui-common";
import { LotPicker } from "../../../../core/components/lots/LotPicker";
import type { ReturnSource } from "../../api/returns";
import type { Entry } from "./useReturn";

type Props = {
  line: ReturnSource["lines"][number];
  entries: Entry[];
  /** Set when lots are chosen: a tracked item going back to its supplier. */
  lotWarehouseId?: string;
  onChange: (entries: Entry[]) => void;
};

/** One source line: one quantity, or one per lot when the goods come from several. */
export function ReturnLineRows({ line, entries, ...p }: Props) {
  const { t } = useTranslation();
  const rows = entries.length ? entries : [{ quantity: "" }];
  const byLot =
    p.lotWarehouseId !== undefined &&
    !!line.tracking &&
    line.tracking !== "none";
  const edit = (at: number, patch: Partial<Entry>) =>
    p.onChange(rows.map((r, i) => (i === at ? { ...r, ...patch } : r)));
  return (
    <>
      {rows.map((row, at) => (
        <div
          key={at}
          className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_1fr_8rem_2.5rem]"
        >
          <div className="min-w-0">
            {at === 0 && (
              <>
                <div className="truncate font-medium">{line.item}</div>
                <div className="text-xs opacity-70">
                  {line.sku} ·{" "}
                  {t("retail.returns.left", {
                    left: line.returnableQuantity,
                    of: line.quantity,
                  })}
                </div>
              </>
            )}
          </div>
          {byLot ? (
            <LotPicker
              itemId={line.itemId}
              warehouseId={p.lotWarehouseId!}
              value={row.lotId ?? ""}
              onChange={(lotId) => edit(at, { lotId })}
            />
          ) : (
            <span />
          )}
          <Input
            label={t("retail.counter.quantity")}
            value={row.quantity}
            inputMode="decimal"
            disabled={Number(line.returnableQuantity) <= 0}
            onChange={(e) => edit(at, { quantity: e.target.value })}
          />
          {byLot && at > 0 ? (
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("retail.returns.removeLot")}
              onClick={() => p.onChange(rows.filter((_, i) => i !== at))}
            >
              <Trash2 size={14} aria-hidden="true" />
            </Button>
          ) : (
            <span />
          )}
        </div>
      ))}
      {byLot && Number(line.returnableQuantity) > 0 && (
        <Button
          size="sm"
          variant="ghost"
          className="self-start"
          onClick={() => p.onChange([...rows, { quantity: "" }])}
        >
          <Plus size={14} aria-hidden="true" />
          {t("retail.returns.addLot")}
        </Button>
      )}
    </>
  );
}
