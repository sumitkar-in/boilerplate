import type { TFunction } from "i18next";
import {
  Button,
  StatusPill,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";

const plain = { filterable: false, sortable: false } as const;

export const textColumn = <T,>(
  key: string,
  title: string,
  value: (row: T) => string,
): AdvancedTableColumn<T> => ({ key, title, ...plain, getValue: value });

export const statusColumn = <T extends { isActive: boolean }>(
  t: TFunction,
): AdvancedTableColumn<T> => ({
  key: "status",
  title: t("inventory.status"),
  ...plain,
  getValue: (r) => String(r.isActive),
  render: (r) => (
    <StatusPill
      label={t(r.isActive ? "inventory.active" : "inventory.inactive")}
      tone={r.isActive ? "success" : "neutral"}
      dot={false}
    />
  ),
});

export const actionColumn = <T,>(
  t: TFunction,
  onEdit: (row: T) => void,
  onDelete: (row: T) => void,
): AdvancedTableColumn<T> => ({
  key: "actions",
  title: "",
  ...plain,
  getValue: () => "",
  render: (r) => (
    <>
      <Button size="sm" variant="ghost" onClick={() => onEdit(r)}>
        {t("inventory.edit")}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => onDelete(r)}>
        {t("inventory.delete")}
      </Button>
    </>
  ),
});
