import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Select, useAsyncData } from "@boilerplate/ui-common";
import { getAvailableLots, type AvailableLot } from "../../lots";

type Props = {
  itemId: string;
  warehouseId: string;
  value: string;
  /** The chosen lot, or "" when it is cleared. */
  onChange: (lotId: string, lot: AvailableLot | null) => void;
};

/** Chooses which lot of a tracked item goes out: only lots with stock, earliest expiry first. */
export function LotPicker({ itemId, warehouseId, value, onChange }: Props) {
  const { t } = useTranslation();
  const load = useCallback(
    () =>
      warehouseId ? getAvailableLots(itemId, warehouseId) : Promise.resolve([]),
    [itemId, warehouseId],
  );
  const { data } = useAsyncData(load, t("common.failed"));
  const lots = data ?? [];
  const label = (l: AvailableLot) =>
    [
      l.lotNo,
      l.expiryDate
        ? l.expired
          ? t("lots.expired", { date: l.expiryDate })
          : t("lots.expires", { date: l.expiryDate })
        : null,
      t("lots.onHand", { qty: l.quantity }),
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <Select
      label={t("lots.lot")}
      value={value}
      options={[
        { value: "", label: t("lots.choose") },
        ...lots.map((l) => ({ value: l.lotId, label: label(l) })),
      ]}
      onChange={(e) =>
        onChange(
          e.target.value,
          lots.find((l) => l.lotId === e.target.value) ?? null,
        )
      }
    />
  );
}
