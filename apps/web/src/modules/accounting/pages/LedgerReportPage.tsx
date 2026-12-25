import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  EmptyState,
  ErrorState,
  Select,
  useServerTable,
} from "@boilerplate/ui-common";
import {
  getLedgerReport,
  listBookLedgers,
  listLedgerOptions,
  type LedgerLine,
  type LedgerReport,
  type Range,
} from "../api";
import { BalanceCell } from "../components/BalanceCell";
import { ledgerColumns } from "../components/ledgerColumns";
import { RangeBar } from "../components/RangeBar";
import { ExportButtons } from "../components/ExportButtons";
import { useLoad } from "../hooks";

/** One ledger's lines with a running balance; opening and closing balances cover the whole range. */
export function LedgerReportPage({ book }: { book?: "cash" | "bank" }) {
  const { t } = useTranslation();
  const table = useServerTable(100);
  const loadLedgers = useCallback(
    () => (book ? listBookLedgers(book) : listLedgerOptions()),
    [book],
  );
  const ledgers = useLoad(loadLedgers);
  const [query] = useSearchParams();
  const [ledgerId, setLedgerId] = useState(query.get("ledgerId") ?? "");
  const [initial] = useState<Range>(() => ({
    from: query.get("from") ?? undefined,
    to: query.get("to") ?? undefined,
    branchId: query.get("branchId") ?? undefined,
  }));
  const [range, setRange] = useState<Range>(initial);
  // Set by a statement filtered to one cost centre; changing the filters here drops it.
  const [costCentreId, setCostCentreId] = useState(
    query.get("costCentreId") ?? undefined,
  );
  // A book with one ledger opens on it.
  const only = ledgers.data?.rows.length === 1 ? ledgers.data.rows[0].id : "";
  if (book && only && !ledgerId) setLedgerId(only);
  const [report, setReport] = useState<LedgerReport | null>(null);
  const [error, setError] = useState("");
  const { page, pageSize, setPage } = table;

  const load = useCallback(async () => {
    if (!ledgerId) return;
    try {
      setError("");
      setReport(
        await getLedgerReport({
          ...range,
          ...(costCentreId && { costCentreId }),
          ledgerId,
          limit: pageSize,
          offset: page * pageSize,
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : t("accounting.loadFailed"));
    }
  }, [ledgerId, range, costCentreId, page, pageSize, t]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const currency = report?.currency ?? "INR";
  const columns = ledgerColumns(t, currency);
  const options = [
    { label: t("accounting.reports.pickLedger"), value: "" },
    ...(ledgers.data?.rows ?? []).map((l) => ({
      label: `${l.code} ${l.name}`,
      value: l.id,
    })),
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t(
        book ? `accounting.tabs.${book}-book` : "accounting.reports.ledgerReport",
      )}
    >
      <div className="ui-page-body">
        <RangeBar
          initial={initial}
          onApply={(r) => {
            setPage(0);
            setCostCentreId(undefined);
            setRange(r);
          }}
        >
          <Select
            label={t("accounting.reports.ledger")}
            value={ledgerId}
            options={options}
            onChange={(e) => {
              setPage(0);
              setReport(null);
              setLedgerId(e.target.value);
            }}
          />
        </RangeBar>
        {ledgerId && (
          <div className="px-4 py-2">
            <ExportButtons
              resource="ledger"
              query={{ ...range, costCentreId, ledgerId }}
            />
          </div>
        )}
        {error && <ErrorState title={error} onRetry={() => void load()} />}
        {!ledgerId && !error && (
          <EmptyState title={t("accounting.reports.pickLedger")} />
        )}
        {report && (
          <>
            <div className="flex flex-wrap items-center gap-6 border-b border-[var(--border)] bg-[var(--surface-soft)] px-4 py-2.5 text-sm">
              <div>
                <span className="text-[var(--text-muted)]">
                  {t("accounting.reports.opening")}:{" "}
                </span>
                <BalanceCell bal={report.opening} currency={currency} />
              </div>
              <div>
                <span className="text-[var(--text-muted)]">
                  {t("accounting.reports.closing")}:{" "}
                </span>
                <BalanceCell bal={report.closing} currency={currency} />
              </div>
            </div>
            <AdvancedDataTable<LedgerLine>
              data={report.rows}
              columns={columns}
              rowKey={(r) => `${r.voucherId}-${r.lineNo}`}
              emptyMessage={t("accounting.reports.empty")}
              enableToolbar={false}
              pagination={{
                page,
                pageSize,
                total: report.total,
                onPageChange: setPage,
                onPageSizeChange: table.setPageSize,
              }}
            />
          </>
        )}
      </div>
    </section>
  );
}
