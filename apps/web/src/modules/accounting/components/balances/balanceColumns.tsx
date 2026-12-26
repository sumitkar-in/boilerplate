import type { TFunction } from "i18next";
import { Link } from "react-router-dom";
import { List } from "lucide-react";
import type { PartySide } from "@boilerplate/contracts";
import { MoneyDisplay, type AdvancedTableColumn } from "@boilerplate/ui-common";
import { BALANCE_AMOUNTS, type PartyBalanceRow } from "../../api/partyBalances";
import { ExportButtons } from "../ExportButtons";

const plain = { sortable: false, filterable: false } as const;

export function balanceColumns(
  t: TFunction,
  side: PartySide,
  currency: string,
): AdvancedTableColumn<PartyBalanceRow>[] {
  return [
    {
      key: "party",
      title: t("accounting.receivables.party"),
      ...plain,
      getValue: (r) => `${r.partyCode} ${r.partyName}`,
    },
    ...BALANCE_AMOUNTS.map((key) => ({
      key,
      title: t(`accounting.balances.amounts.${key}`),
      ...plain,
      align: "right" as const,
      getValue: (r: PartyBalanceRow) => r[key],
      render: (r: PartyBalanceRow) => (
        <MoneyDisplay minorUnits={r[key]} currency={currency} />
      ),
    })),
    {
      key: "oldest",
      title: t("accounting.balances.oldestDue"),
      ...plain,
      getValue: (r) => r.oldestDueDate ?? "",
    },
    {
      key: "actions",
      title: "",
      ...plain,
      isAction: true,
      render: (r) => (
        <div className="flex w-max items-center justify-end gap-1">
          <Link
            to={`../${side}-invoices?partyId=${r.partyId}`}
            aria-label={t("accounting.balances.openBills", {
              name: r.partyName,
            })}
            title={t("accounting.balances.openBills", { name: r.partyName })}
          >
            <List size={14} aria-hidden="true" />
          </Link>
          {/* The party's ledger is its statement. */}
          <ExportButtons
            resource="ledger"
            query={{ ledgerId: r.ledgerId }}
            formats={["pdf"]}
          />
        </div>
      ),
    },
  ];
}
