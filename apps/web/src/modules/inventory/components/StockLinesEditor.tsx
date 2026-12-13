import { useTranslation } from "react-i18next";
import { Button, useAsyncData } from "@boilerplate/ui-common";
import { items, warehouses } from "../api/masters";
import { StockLineRow } from "./StockLineRow";
import { blankLine, type StockLine } from "./stockLine";

/** The rows of a stock document: item, warehouse, quantity and cost, plus lots for tracked items. */
export function StockLinesEditor({
  lines,
  type,
  onChange,
}: {
  lines: StockLine[];
  type: string;
  onChange: (lines: StockLine[]) => void;
}) {
  const { t } = useTranslation();
  const failed = t("inventory.loadFailed");
  const { data: itemList } = useAsyncData(items.all, failed);
  const { data: houses } = useAsyncData(warehouses.all, failed);
  const edit = (n: number, patch: Partial<StockLine>) =>
    onChange(lines.map((l, i) => (i === n ? { ...l, ...patch } : l)));
  return (
    <>
      {lines.map((l, n) => (
        <StockLineRow
          key={n}
          line={l}
          type={type}
          items={itemList ?? []}
          houses={houses ?? []}
          canRemove={lines.length > 1}
          onChange={(patch) => edit(n, patch)}
          onRemove={() => onChange(lines.filter((_, i) => i !== n))}
        />
      ))}
      <Button
        className="mt-3"
        variant="ghost"
        size="sm"
        onClick={() =>
          onChange([...lines, blankLine(lines[lines.length - 1].warehouseId)])
        }
      >
        {t("inventory.documents.addLine")}
      </Button>
    </>
  );
}
