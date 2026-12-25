import { Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, Input, useAsyncData } from "@boilerplate/ui-common";
import {
  blankLot,
  getLotFields,
  isSingleUnit,
  type ItemTracking,
  type LotRow,
} from "../../lots";
import { UnitScanner } from "./UnitScanner";

type Props = {
  tracking: ItemTracking;
  hasExpiry: boolean;
  rows: LotRow[];
  onChange: (rows: LotRow[]) => void;
};

/**
 * The lots that make up goods coming in: a number (batch, serial or IMEI), a quantity (one for a serial or IMEI),
 * the expiry date when the item has one, and any extra fields the tenant defined.
 */
export function LotRows({ tracking, hasExpiry, rows, onChange }: Props) {
  const { t } = useTranslation();
  const { data: fields } = useAsyncData(getLotFields, t("common.failed"));
  const single = isSingleUnit(tracking);
  const edit = (key: string, patch: Partial<LotRow>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const active = (fields ?? []).filter((f) => f.isActive);
  return (
    <div className="mt-2 flex flex-col gap-2 rounded-md border border-[var(--border)] p-2 [&_.ui-field]:mb-0">
      {rows.map((r) => (
        <div key={r.key} className="flex flex-wrap items-end gap-2">
          <Input
            label={t(`lots.number.${tracking}`)}
            value={r.lotNo}
            onChange={(e) => edit(r.key, { lotNo: e.target.value })}
          />
          {tracking === "imei" && (
            <Input
              label={t("lots.number.imei2")}
              value={r.imei2}
              onChange={(e) => edit(r.key, { imei2: e.target.value })}
            />
          )}
          {!single && (
            <Input
              label={t("lots.quantity")}
              value={r.quantity}
              inputMode="decimal"
              className="w-24"
              onChange={(e) => edit(r.key, { quantity: e.target.value })}
            />
          )}
          {hasExpiry && (
            <Input
              label={t("lots.expiry")}
              type="date"
              value={r.expiryDate}
              onChange={(e) => edit(r.key, { expiryDate: e.target.value })}
            />
          )}
          {active.map((f) => (
            <Input
              key={f.code}
              label={f.label}
              type={
                f.kind === "number"
                  ? "number"
                  : f.kind === "date"
                    ? "date"
                    : "text"
              }
              value={r.attributes[f.code] ?? ""}
              onChange={(e) =>
                edit(r.key, {
                  attributes: { ...r.attributes, [f.code]: e.target.value },
                })
              }
            />
          ))}
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("lots.remove")}
            disabled={rows.length === 1}
            onClick={() => onChange(rows.filter((x) => x.key !== r.key))}
          >
            <Trash2 size={14} aria-hidden="true" />
          </Button>
        </div>
      ))}
      {single && (
        <UnitScanner
          tracking={tracking}
          onAdd={(units) =>
            onChange([
              ...rows.filter((r) => r.lotNo.trim()),
              ...units.map((u) => ({ ...blankLot("1"), ...u })),
            ])
          }
        />
      )}
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onChange([...rows, blankLot(single ? "1" : "")])}
        >
          <Plus size={14} aria-hidden="true" /> {t("lots.add")}
        </Button>
      </div>
    </div>
  );
}
