import { useTranslation } from "react-i18next";
import { LotChecklist } from "../../../core/components/lots/LotChecklist";
import { type GrnUnits } from "./grnUnits";
import type { TransferLine } from "../api/stock";

export function GrnLots({
  lots,
  value,
  onChange,
}: {
  lots: TransferLine["lots"];
  value: GrnUnits;
  onChange: (value: GrnUnits) => void;
}) {
  const { t } = useTranslation();
  const open = lots
    .filter((l) => Number(l.inTransitQty) > 0)
    .map((l) => ({ ...l, max: l.inTransitQty }));
  const single = open.every((l) => l.max === "1");
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {(["got", "short"] as const).map((side) => (
        <div key={side}>
          <div className="text-xs opacity-70">
            {t(`inventory.transfers.${side === "got" ? "arrived" : "short"}`)}
          </div>
          <LotChecklist
            lots={open}
            single={single}
            value={value[side]}
            onChange={(v) => onChange({ ...value, [side]: v })}
          />
        </div>
      ))}
    </div>
  );
}
