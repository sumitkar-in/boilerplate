import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  buildQueryString,
  Card,
  EmptyState,
  ErrorState,
  MoneyDisplay,
  StatusPill,
} from "@boilerplate/ui-common";
import { PdfButton } from "../../../core/components/PdfButton";
import { getTrialBalance, type Range, type TrialBalance } from "../api";
import { RangeBar } from "../components/RangeBar";
import { ExportButtons } from "../components/ExportButtons";
import { ledgerLink } from "../components/statements/ledgerLink";

type Cols = Pick<
  TrialBalance["totals"],
  | "openingDebitMinor"
  | "openingCreditMinor"
  | "debitMinor"
  | "creditMinor"
  | "closingDebitMinor"
  | "closingCreditMinor"
>;
const COLS: Array<keyof Cols> = [
  "openingDebitMinor",
  "openingCreditMinor",
  "debitMinor",
  "creditMinor",
  "closingDebitMinor",
  "closingCreditMinor",
];

/** Opening, period and closing balances per ledger; the totals must agree, and say so when they do not. */
export function TrialBalancePage() {
  const { t } = useTranslation();
  const [range, setRange] = useState<Range>({});
  const [tb, setTb] = useState<TrialBalance | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      setTb(await getTrialBalance(range));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("accounting.loadFailed"));
    }
  }, [range, t]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const money = (v: string) => (
    <MoneyDisplay minorUnits={v} currency={tb?.currency ?? undefined} />
  );
  return (
    <section
      className="flex flex-col gap-4"
      aria-label={t("accounting.reports.trialBalance")}
    >
      <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <RangeBar onApply={setRange} />
      </div>
      <div className="flex justify-end gap-2">
        <ExportButtons
          resource="trial-balance"
          query={range}
          formats={["csv", "xlsx"]}
        />
        <PdfButton
          path={`/accounting/reports/trial-balance/pdf${buildQueryString(range)}`}
        />
      </div>
      {error && <ErrorState title={error} onRetry={() => void load()} />}
      {tb && !tb.balanced && (
        <div>
          <StatusPill
            label={t("accounting.reports.notBalanced")}
            tone="danger"
          />
        </div>
      )}
      <Card>
        {tb && tb.rows.length === 0 ? (
          <EmptyState title={t("accounting.reports.empty")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>{t("accounting.reports.ledger")}</th>
                  {COLS.map((c) => (
                    <th key={c}>{t(`accounting.reports.cols.${c}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tb?.rows.map((r) => (
                  <tr key={r.ledgerId}>
                    <td>
                      <Link
                        className="underline"
                        to={ledgerLink(r.ledgerId, { ...range })}
                      >
                        {r.code} {r.name}
                      </Link>
                    </td>
                    {COLS.map((c) => (
                      <td key={c}>{money(r[c])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {tb && tb.rows.length > 0 && (
                <tfoot>
                  <tr>
                    <th>{t("accounting.reports.total")}</th>
                    {COLS.map((c) => (
                      <th key={c}>{money(tb.totals[c])}</th>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </Card>
    </section>
  );
}
