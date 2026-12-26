import type { TFunction } from "i18next";
import { MoneyDisplay, type AdvancedTableColumn } from "@boilerplate/ui-common";
import type { OpenBillRow } from "../../api/partyBalances";
import { AttachmentsButton } from "../AttachmentsButton";

const plain = { sortable: false, filterable: false } as const;

export function billColumns(
  t: TFunction,
  compareTo: string,
): AdvancedTableColumn<OpenBillRow>[] {
  const text = (
    key: string,
    title: string,
    getValue: (r: OpenBillRow) => string,
  ) => ({
    key,
    title,
    ...plain,
    getValue,
  });
  const money = (
    key: "amount" | "outstanding" | "compared",
    title: string,
  ) => ({
    ...text(key, title, (r) => r[key] ?? ""),
    align: "right" as const,
    render: (r: OpenBillRow) =>
      r[key] === null ? null : (
        <MoneyDisplay minorUnits={r[key]} currency={r.currency} />
      ),
  });
  return [
    text("party", t("accounting.receivables.party"), (r) => r.partyName),
    text("billNo", t("accounting.bills.billNo"), (r) => r.billNo),
    text("billDate", t("accounting.bills.billDate"), (r) => r.billDate),
    text("dueDate", t("accounting.bills.dueDate"), (r) => r.dueDate),
    text("overdueDays", t("accounting.balances.overdueDays"), (r) =>
      String(r.overdueDays),
    ),
    text("bucket", t("accounting.balances.bucket"), (r) => r.bucket),
    money("amount", t("accounting.bills.amount")),
    money("outstanding", t("accounting.bills.outstanding")),
    ...(compareTo
      ? [money("compared", t("accounting.balances.asOf", { date: compareTo }))]
      : []),
    {
      key: "actions",
      title: "",
      ...plain,
      isAction: true,
      render: (r) => <AttachmentsButton voucherId={r.voucherId} />,
    },
  ];
}
