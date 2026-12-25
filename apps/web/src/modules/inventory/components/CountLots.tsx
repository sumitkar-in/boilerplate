import { useTranslation } from "react-i18next";
import { LotChecklist } from "../../../core/components/lots/LotChecklist";
import type { CountLine } from "../api/stock";

/**
 * The units or batches found of one tracked item. "Counted" is explicit: an item nobody counted is left alone,
 * while a counted item with nothing ticked is all missing.
 */
export function CountLots({
  line,
  value,
  onChange,
}: {
  line: CountLine;
  value: Record<string, string> | null;
  onChange: (value: Record<string, string> | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={value !== null}
          onChange={(e) => onChange(e.target.checked ? {} : null)}
        />
        {t("inventory.counts.didCount")}
      </label>
      {value !== null && (
        <LotChecklist
          lots={line.lots.map((l) => ({ ...l, max: l.systemQty }))}
          single={line.lots.every((l) => l.systemQty === "1")}
          value={value}
          onChange={onChange}
        />
      )}
    </div>
  );
}
