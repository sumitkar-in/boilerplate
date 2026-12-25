import { useTranslation } from "react-i18next";
import { Button } from "@boilerplate/ui-common";
import type { ReturnSource } from "../../api/returns";
import { ReturnLineRows } from "./ReturnLineRows";
import type { Entry } from "./useReturn";

type Props = {
  lines: ReturnSource["lines"];
  entries: Record<number, Entry[]>;
  /** Set for a purchase return, where the lot of a tracked item is chosen. */
  lotWarehouseId?: string;
  onChange: (entries: Record<number, Entry[]>) => void;
};

/** How much of each line comes back. */
export function ReturnLines(p: Props) {
  const { t } = useTranslation();
  const all = () =>
    p.onChange(
      Object.fromEntries(
        p.lines
          .filter((l) => Number(l.returnableQuantity) > 0)
          .map((l) => [
            l.lineNo,
            [{ ...p.entries[l.lineNo]?.[0], quantity: l.returnableQuantity }],
          ]),
      ),
    );
  return (
    <div className="flex flex-col gap-2 [&_.ui-field]:mb-0!">
      <Button variant="outline" size="sm" className="self-end" onClick={all}>
        {t("retail.returns.all")}
      </Button>
      {p.lines.map((l) => (
        <ReturnLineRows
          key={l.lineNo}
          line={l}
          entries={p.entries[l.lineNo] ?? []}
          lotWarehouseId={p.lotWarehouseId}
          onChange={(rows) => p.onChange({ ...p.entries, [l.lineNo]: rows })}
        />
      ))}
    </div>
  );
}
