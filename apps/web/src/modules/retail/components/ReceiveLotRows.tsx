import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, DateInput, Input, MoneyInput } from "@boilerplate/ui-common";
import { UnitScanner } from "../../../core/components/lots/UnitScanner";
import { isSingleUnit, type ItemTracking } from "../../../core/lots";
import type { GrnLotInput } from "../api/retail";

type Props = {
  tracking: ItemTracking;
  lots: GrnLotInput[];
  /** The quantity arriving on the line, which the units must add up to. */
  received: string;
  currency: string;
  onEdit: (index: number, patch: Partial<GrnLotInput>) => void;
  onRemove: (index: number) => void;
  onScan: (units: Array<{ lotNo: string; imei2: string }>) => void;
};

/** The lots or units of one received line: scanned in bulk, or typed one by one. */
export function ReceiveLotRows(p: Props) {
  const { tracking, lots, currency, onEdit, onRemove } = p;
  const { t } = useTranslation();
  return (
    <>
      {isSingleUnit(tracking) && (
        <div className="flex flex-col gap-1">
          <UnitScanner tracking={tracking} onAdd={p.onScan} />
          <span className="text-xs opacity-70">
            {t("lots.scan.count", { got: lots.length, qty: p.received })}
          </span>
        </div>
      )}
      {lots.map((lot, idx) => (
        <div
          key={idx}
          className="grid grid-cols-1 sm:grid-cols-[1.2fr_5rem_8.5rem_8.5rem_7.5rem_auto] items-end gap-2 border-t border-[var(--border)] pt-2"
        >
          <Input
            label={idx === 0 ? t("inventory.lots.lotNo") : undefined}
            placeholder="BATCH-01"
            value={lot.lotNo}
            onChange={(e) => onEdit(idx, { lotNo: e.target.value })}
          />
          <Input
            label={idx === 0 ? t("retail.counter.quantity") : undefined}
            value={lot.quantity}
            inputMode="decimal"
            onChange={(e) => onEdit(idx, { quantity: e.target.value })}
          />
          <DateInput
            label={idx === 0 ? t("inventory.lots.mfgDate") : undefined}
            value={lot.mfgDate ?? ""}
            onChange={(mfgDate) => onEdit(idx, { mfgDate })}
          />
          <DateInput
            label={idx === 0 ? t("inventory.lots.expiryDate") : undefined}
            value={lot.expiryDate ?? ""}
            onChange={(expiryDate) => onEdit(idx, { expiryDate })}
          />
          <MoneyInput
            label={idx === 0 ? t("inventory.items.salePrice") : undefined}
            currency={currency}
            value={lot.salePriceMinor ?? "0"}
            onChange={(salePriceMinor) => onEdit(idx, { salePriceMinor })}
          />
          <Button
            variant="ghost"
            size="sm"
            className="h-[36px]"
            aria-label={t("retail.remove")}
            onClick={() => onRemove(idx)}
          >
            <Trash2 size={14} aria-hidden="true" />
          </Button>
        </div>
      ))}
      {tracking === "imei" &&
        lots.map((lot, idx) => (
          <Input
            key={idx}
            label={`${t("lots.number.imei2")} · ${lot.lotNo || idx + 1}`}
            value={lot.imei2 ?? ""}
            onChange={(e) => onEdit(idx, { imei2: e.target.value })}
          />
        ))}
    </>
  );
}
