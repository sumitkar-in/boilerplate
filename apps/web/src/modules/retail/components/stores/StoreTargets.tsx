import { useTranslation } from "react-i18next";
import { Select, useAsyncData } from "@boilerplate/ui-common";
import { useBranches } from "../../../accounting";
import { itemRefs, warehouseRefs } from "../../api/refs";
import { listModes } from "../../api/retail";

export type Targets = {
  modeId: string;
  branchId: string;
  warehouseId: string;
  shippingItemId: string;
};

type Props = { value: Targets; onChange: (v: Targets) => void };

export function StoreTargets({ value, onChange }: Props) {
  const { t } = useTranslation();
  const failed = t("retail.failed");
  const { branches } = useBranches(false);
  const { data: modes } = useAsyncData(listModes, failed);
  const { data: warehouses } = useAsyncData(warehouseRefs, failed);
  const { data: items } = useAsyncData(itemRefs, failed);
  const field = (
    key: keyof Targets,
    label: string,
    empty: string,
    list: ReadonlyArray<{ id: string; name: string }>,
  ) => (
    <Select
      label={label}
      value={value[key]}
      options={[
        { value: "", label: empty },
        ...list.map((x) => ({ value: x.id, label: x.name })),
      ]}
      onChange={(e) => onChange({ ...value, [key]: e.target.value })}
    />
  );
  return (
    <>
      {field(
        "modeId",
        t("retail.stores.mode"),
        t("retail.choose"),
        // Online money never lands in a cash drawer.
        (modes ?? []).filter((m) => !["cash", "exchange"].includes(m.kind)),
      )}
      {branches.length > 0 &&
        field(
          "branchId",
          t("retail.lists.branch"),
          t("retail.stores.defaultChoice"),
          branches,
        )}
      {field(
        "warehouseId",
        t("retail.stores.warehouse"),
        t("retail.stores.defaultChoice"),
        warehouses ?? [],
      )}
      {field(
        "shippingItemId",
        t("retail.stores.shippingItem"),
        t("retail.stores.none"),
        (items ?? []).filter((i) => !i.isStocked),
      )}
    </>
  );
}
