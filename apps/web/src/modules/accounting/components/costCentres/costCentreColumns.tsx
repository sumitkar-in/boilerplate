import type { TFunction } from "i18next";
import {
  Button,
  StatusPill,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import type { CostCentre } from "../../api/costCentres";

const plain = { filterable: false, sortable: false } as const;

/** Columns of the cost centre table; the buttons show only when handlers are given. */
export function costCentreColumns(
  t: TFunction,
  all: CostCentre[],
  onEdit?: (c: CostCentre) => void,
  onDelete?: (c: CostCentre) => void,
): AdvancedTableColumn<CostCentre>[] {
  const codeOf = new Map(all.map((c) => [c.id, c.code]));
  const columns: AdvancedTableColumn<CostCentre>[] = [
    {
      key: "code",
      title: t("accounting.costCentres.code"),
      ...plain,
      getValue: (r) => r.code,
    },
    {
      key: "name",
      title: t("accounting.costCentres.name"),
      ...plain,
      getValue: (r) => r.name,
    },
    {
      key: "parent",
      title: t("accounting.costCentres.parent"),
      ...plain,
      getValue: (r) => (r.parentId ? (codeOf.get(r.parentId) ?? "") : ""),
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
  if (!onEdit || !onDelete) return columns;
  return [
    ...columns,
    {
      key: "actions",
      title: "",
      ...plain,
      getValue: () => "",
      render: (r) => (
        <>
          <Button size="sm" variant="ghost" onClick={() => onEdit(r)}>
            {t("accounting.costCentres.edit")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onDelete(r)}>
            {t("accounting.costCentres.delete")}
          </Button>
        </>
      ),
    },
  ];
}
