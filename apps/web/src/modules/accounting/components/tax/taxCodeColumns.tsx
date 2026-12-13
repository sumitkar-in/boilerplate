import {
  Button,
  RowActions,
  StatusPill,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import type { TFunction } from "i18next";
import type { TaxCode } from "../../api/tax";

const plain = { filterable: false, sortable: false } as const;

type Handlers = {
  onEdit?: (c: TaxCode) => void;
  onRates: (c: TaxCode) => void;
};

/** Tax code columns. Rates open a dialog; editing is offered only to roles that may configure. */
export function taxCodeColumns(
  t: TFunction,
  { onEdit, onRates }: Handlers,
): AdvancedTableColumn<TaxCode>[] {
  return [
    {
      key: "code",
      title: t("accounting.tax.code"),
      filterable: false,
      getValue: (r) => r.code,
    },
    {
      key: "name",
      title: t("accounting.tax.name"),
      filterable: false,
      getValue: (r) => r.name,
    },
    {
      key: "kind",
      title: t("accounting.tax.kind"),
      ...plain,
      getValue: (r) => r.kind,
      render: (r) => t(`accounting.tax.kinds.${r.kind}`),
    },
    {
      key: "rateClass",
      title: t("accounting.tax.rateClass"),
      ...plain,
      getValue: (r) => r.rateClass,
      render: (r) => t(`accounting.tax.rateClasses.${r.rateClass}`),
    },
    {
      key: "isActive",
      title: t("accounting.tax.status"),
      ...plain,
      getValue: (r) => String(r.isActive),
      render: (r) => (
        <StatusPill tone={r.isActive ? "success" : "neutral"}>
          {t(r.isActive ? "accounting.tax.active" : "accounting.tax.inactive")}
        </StatusPill>
      ),
    },
    {
      key: "actions",
      title: "",
      isAction: true,
      render: (r) => (
        <RowActions
          extra={
            <Button size="sm" variant="ghost" onClick={() => onRates(r)}>
              {t("accounting.tax.rates")}
            </Button>
          }
          onEdit={onEdit ? () => onEdit(r) : undefined}
          editLabel={t("accounting.tax.edit")}
        />
      ),
    },
  ];
}
