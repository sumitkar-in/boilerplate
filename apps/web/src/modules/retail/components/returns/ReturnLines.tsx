import { useTranslation } from "react-i18next";
import { Button, Input } from "@boilerplate/ui-common";
import { LotPicker } from "../../../../core/components/lots/LotPicker";
import type { ReturnSource } from "../../api/returns";
import type { Entry } from "./useReturn";

type Props = {
  lines: ReturnSource["lines"];
  entries: Record<number, Entry>;
  /** Set for a purchase return, where the lot of a tracked item is chosen. */
  lotWarehouseId?: string;
  onChange: (entries: Record<number, Entry>) => void;
};

/** How much of each line comes back. */
export function ReturnLines(p: Props) {
  const { t } = useTranslation();
  const edit = (lineNo: number, patch: Partial<Entry>) =>
    p.onChange({
      ...p.entries,
      [lineNo]: Object.assign({ quantity: "" }, p.entries[lineNo], patch),
    });
  const all = () =>
    p.onChange(
      Object.fromEntries(
        p.lines
          .filter((l) => Number(l.returnableQuantity) > 0)
          .map((l) => [
            l.lineNo,
            { ...p.entries[l.lineNo], quantity: l.returnableQuantity },
          ]),
      ),
    );
  return (
    <div className="flex flex-col gap-2 [&_.ui-field]:mb-0!">
      <Button variant="outline" size="sm" className="self-end" onClick={all}>
        {t("retail.returns.all")}
      </Button>
      {p.lines.map((l) => (
        <div
          key={l.lineNo}
          className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_1fr_8rem]"
        >
          <div className="min-w-0">
            <div className="truncate font-medium">{l.item}</div>
            <div className="text-xs opacity-70">
              {l.sku} ·{" "}
              {t("retail.returns.left", {
                left: l.returnableQuantity,
                of: l.quantity,
              })}
            </div>
          </div>
          {p.lotWarehouseId !== undefined &&
          l.tracking &&
          l.tracking !== "none" ? (
            <LotPicker
              itemId={l.itemId}
              warehouseId={p.lotWarehouseId}
              value={p.entries[l.lineNo]?.lotId ?? ""}
              onChange={(lotId) => edit(l.lineNo, { lotId })}
            />
          ) : (
            <span />
          )}
          <Input
            label={t("retail.counter.quantity")}
            value={p.entries[l.lineNo]?.quantity ?? ""}
            inputMode="decimal"
            disabled={Number(l.returnableQuantity) <= 0}
            onChange={(e) => edit(l.lineNo, { quantity: e.target.value })}
          />
        </div>
      ))}
    </div>
  );
}
