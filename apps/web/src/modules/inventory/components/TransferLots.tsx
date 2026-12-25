import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { LotChecklist } from "../../../core/components/lots/LotChecklist";
import {
  getAvailableLots,
  isSingleUnit,
  type ItemTracking,
} from "../../../core/lots";

/** The units or batches of a tracked item that are sent from the source warehouse. */
export function TransferLots({
  itemId,
  tracking,
  warehouseId,
  value,
  onChange,
}: {
  itemId: string;
  tracking: ItemTracking;
  warehouseId: string;
  value: Record<string, string>;
  onChange: (value: Record<string, string>) => void;
}) {
  const { t } = useTranslation();
  const load = useCallback(
    () =>
      warehouseId ? getAvailableLots(itemId, warehouseId) : Promise.resolve([]),
    [itemId, warehouseId],
  );
  const { data } = useAsyncData(load, t("common.failed"));
  return (
    <div className="col-span-full">
      <LotChecklist
        lots={(data ?? []).map((l) => ({ ...l, max: l.quantity }))}
        single={isSingleUnit(tracking)}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}
