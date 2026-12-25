import type { TFunction } from "i18next";
import {
  Button,
  MoneyDisplay,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import type { FxBill } from "../../api/fx";

const plain = { filterable: false, sortable: false } as const;

export function foreignColumns(
  t: TFunction,
  onPay?: (bill: FxBill) => void,
): AdvancedTableColumn<FxBill>[] {
  const text = (key: "billNo" | "partyName" | "billDate", title: string) => ({
    key,
    title,
    ...plain,
    getValue: (r: FxBill) => r[key],
  });
  const money = (
    key: "foreignMinor" | "foreignOutstanding" | "baseOutstanding",
    title: string,
  ) => ({
    key,
    title,
    ...plain,
    align: "right" as const,
    getValue: (r: FxBill) => r[key],
    render: (r: FxBill) => (
      <MoneyDisplay
        minorUnits={r[key]}
        currency={key === "baseOutstanding" ? r.baseCurrency : r.currency}
      />
    ),
  });
  return [
    text("billNo", t("accounting.bills.billNo")),
    text("partyName", t("accounting.receivables.party")),
    text("billDate", t("accounting.bills.billDate")),
    money("foreignMinor", t("accounting.fx.amount")),
    {
      key: "rate",
      title: t("accounting.fx.rateColumn"),
      ...plain,
      getValue: (r) => r.rate,
    },
    money("foreignOutstanding", t("accounting.fx.outstanding")),
    money("baseOutstanding", t("accounting.fx.baseOutstanding")),
    {
      key: "actions",
      title: "",
      width: "120px",
      align: "right",
      isAction: true,
      render: (r) =>
        onPay && r.foreignOutstanding !== "0" ? (
          <Button size="sm" variant="ghost" onClick={() => onPay(r)}>
            {t("accounting.fx.settle")}
          </Button>
        ) : null,
    },
  ];
}
