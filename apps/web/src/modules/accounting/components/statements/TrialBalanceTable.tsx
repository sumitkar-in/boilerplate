import { Fragment, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronRight } from "lucide-react";
import { MoneyDisplay } from "@boilerplate/ui-common";
import type { Range, TrialBalance, TrialRow } from "../../api";
import { ledgerLink } from "./ledgerLink";

const COLS = [
  "openingDebitMinor",
  "openingCreditMinor",
  "debitMinor",
  "creditMinor",
  "closingDebitMinor",
  "closingCreditMinor",
] as const;
const PREVIOUS = ["previousDebitMinor", "previousCreditMinor"] as const;
type Col = (typeof COLS)[number] | (typeof PREVIOUS)[number];

type Props = { tb: TrialBalance; range: Range; compared: boolean; grouped: boolean };

/** Ledgers, optionally under their groups with a subtotal each, and the column totals. */
export function TrialBalanceTable({ tb, range, compared, grouped }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string[]>([]);
  const cols: Col[] = compared ? [...COLS, ...PREVIOUS] : [...COLS];
  const cells = (r: Partial<Record<Col, string>>) =>
    cols.map((c) => (
      <td key={c}>
        {r[c] !== undefined && <MoneyDisplay minorUnits={r[c]} currency={tb.currency ?? undefined} />}
      </td>
    ));
  const line = (r: TrialRow) => (
    <tr key={r.ledgerId}>
      <td style={{ paddingInlineStart: grouped ? "2rem" : undefined }}>
        <Link className="underline" to={ledgerLink(r.ledgerId, { ...range })}>
          {r.code} {r.name}
        </Link>
      </td>
      {cells(r)}
    </tr>
  );
  const toggle = (name: string) =>
    setOpen((o) => (o.includes(name) ? o.filter((n) => n !== name) : [...o, name]));

  return (
    <div className="overflow-x-auto">
      <table className="ui-table">
        <thead>
          <tr>
            <th>{t("accounting.reports.ledger")}</th>
            {cols.map((c) => (
              <th key={c}>{t(`accounting.reports.cols.${c}`)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grouped
            ? tb.groups.map((g) => {
                const shown = open.includes(g.name);
                const Icon = shown ? ChevronDown : ChevronRight;
                return (
                  <Fragment key={g.name}>
                    <tr className="font-semibold">
                      <td>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1"
                          aria-expanded={shown}
                          onClick={() => toggle(g.name)}
                        >
                          <Icon size={14} aria-hidden="true" />
                          {g.name}
                        </button>
                      </td>
                      {cells(g)}
                    </tr>
                    {/* grouping only arranges the rows the server returned */}
                    {shown && tb.rows.flatMap((r) => (r.groupName === g.name ? [line(r)] : []))}
                  </Fragment>
                );
              })
            : tb.rows.map(line)}
        </tbody>
        <tfoot>
          <tr>
            <th>{t("accounting.reports.total")}</th>
            {cells(tb.totals)}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
