import type { TFunction } from "i18next";
import {
  MoneyDisplay,
  StatusPill,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";

const plain = { filterable: false, sortable: false } as const;

export const textColumn = <T,>(
  key: string,
  title: string,
  value: (row: T) => string,
): AdvancedTableColumn<T> => ({ key, title, ...plain, getValue: value });

export const moneyColumn = <T,>(
  key: string,
  title: string,
  minor: (row: T) => string,
  currency: (row: T) => string,
): AdvancedTableColumn<T> => ({
  key,
  title,
  ...plain,
  getValue: minor,
  render: (r) => <MoneyDisplay minorUnits={minor(r)} currency={currency(r)} />,
});

const TONE = {
  posted: "success",
  returned: "neutral",
  open: "info",
  partly_received: "warning",
  received: "success",
} as const;

export const statusColumn = <T extends { status: keyof typeof TONE }>(
  t: TFunction,
): AdvancedTableColumn<T> => ({
  key: "status",
  title: t("retail.status"),
  ...plain,
  getValue: (r) => r.status,
  render: (r) => (
    <StatusPill
      label={t(`retail.statuses.${r.status}`)}
      tone={TONE[r.status]}
      dot={false}
    />
  ),
});
