import type { TFunction } from "i18next";
import {
  Button,
  StatusPill,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import type { Branch } from "../../api/branches";

const plain = { filterable: false, sortable: false } as const;

/** Columns of the branches table; the edit and activate buttons show only when handlers are given. */
export function branchColumns(
  t: TFunction,
  onEdit?: (b: Branch) => void,
  onToggle?: (b: Branch) => void,
  onWarehouses?: (b: Branch) => void,
): AdvancedTableColumn<Branch>[] {
  const columns: AdvancedTableColumn<Branch>[] = [
    {
      key: "name",
      title: t("accounting.branches.branch"),
      ...plain,
      getValue: (r) => r.name,
    },
    {
      key: "code",
      title: t("accounting.branches.code"),
      ...plain,
      getValue: (r) => r.code,
    },
    {
      key: "city",
      title: t("accounting.branches.city"),
      ...plain,
      getValue: (r) => r.city ?? "",
    },
    {
      key: "phone",
      title: t("accounting.branches.phone"),
      ...plain,
      getValue: (r) => r.phone ?? "",
    },
    {
      key: "status",
      title: t("accounting.branches.status"),
      ...plain,
      getValue: (r) => String(r.isActive),
      render: (r) => (
        <StatusPill
          label={t(
            r.isActive
              ? "accounting.branches.active"
              : "accounting.branches.inactive",
          )}
          tone={r.isActive ? "success" : "neutral"}
          dot={false}
        />
      ),
    },
  ];
  if (!onEdit && !onToggle && !onWarehouses) return columns;
  return [
    ...columns,
    {
      key: "actions",
      title: "",
      ...plain,
      getValue: () => "",
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          {onWarehouses && (
            <Button size="sm" variant="ghost" onClick={() => onWarehouses(r)}>
              {t("accounting.branches.warehouses")}
            </Button>
          )}
          {onEdit && (
            <Button size="sm" variant="ghost" onClick={() => onEdit(r)}>
              {t("accounting.branches.edit")}
            </Button>
          )}
          {onToggle && (
            <Button size="sm" variant="ghost" onClick={() => onToggle(r)}>
              {t(
                r.isActive
                  ? "accounting.branches.deactivate"
                  : "accounting.branches.activate",
              )}
            </Button>
          )}
        </div>
      ),
    },
  ];
}
