import {
  Button,
  MoneyDisplay,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import type { TFunction } from "i18next";
import type { Settlement } from "../../api/receivables";

const plain = { filterable: false, sortable: false } as const;
export const settlementKey = (s: Settlement) => `${s.voucherId}:${s.lineNo}`;

/** Column definitions for the settlements table; the auto-allocate button shows only when `onAuto` is given. */
export function settlementColumns(
  t: TFunction,
  onAuto?: (s: Settlement) => void,
): AdvancedTableColumn<Settlement>[] {
  const money = (
    k: "amountMinor" | "appliedMinor" | "unappliedMinor",
    title: string,
  ) => ({
    key: k,
    title,
    ...plain,
    align: "right" as const,
    getValue: (r: Settlement) => r[k],
    render: (r: Settlement) => (
      <MoneyDisplay minorUnits={r[k]} currency={r.currency} />
    ),
  });
  return [
    {
      key: "number",
      title: t("accounting.settlements.number"),
      ...plain,
      getValue: (r) => r.number,
    },
    {
      key: "date",
      title: t("accounting.settlements.date"),
      ...plain,
      getValue: (r) => r.voucherDate,
    },
    {
      key: "party",
      title: t("accounting.receivables.party"),
      ...plain,
      getValue: (r) => `${r.partyCode} ${r.partyName}`,
    },
    {
      key: "direction",
      title: t("accounting.bills.direction"),
      ...plain,
      getValue: (r) => r.direction,
      render: (r) => t(`accounting.bills.${r.direction}`),
    },
    money("amountMinor", t("accounting.bills.amount")),
    money("appliedMinor", t("accounting.settlements.applied")),
    money("unappliedMinor", t("accounting.settlements.unapplied")),
    {
      key: "actions",
      title: "",
      isAction: true,
      render: (r) =>
        onAuto && BigInt(r.unappliedMinor) > 0n ? (
          <Button size="sm" variant="outline" onClick={() => onAuto(r)}>
            {t("accounting.settlements.autoAllocate")}
          </Button>
        ) : null,
    },
  ];
}
