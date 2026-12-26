import { useCallback, useState } from "react";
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
  listBookLedgers,
  listLedgerOptions,
  type LedgerFilters,
  type LedgerLine,
  type Range,
} from "../api";
import { LedgerFilterBar } from "../components/LedgerFilterBar";
import { LedgerTotals } from "../components/LedgerTotals";
import { ledgerColumns } from "../components/ledgerColumns";
import { RangeBar } from "../components/RangeBar";
import { ExportButtons } from "../components/ExportButtons";
import { DailyClosing } from "../components/DailyClosing";
import { useLoad } from "../hooks";
import { useLedgerReport } from "../components/useLedgerReport";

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
  const { page, pageSize, setPage } = table;
  const [filters, setFilters] = useState<LedgerFilters>({});
  const { report, setReport, error, load } = useLedgerReport(
    ledgerId,
    { ...range, ...filters, ...(costCentreId && { costCentreId }) },
    page,
    pageSize,
  );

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
              query={{ ...range, ...filters, costCentreId, ledgerId }}
            />
          </div>
        )}
        {ledgerId && (
          <LedgerFilterBar
            value={filters}
            onChange={(next) => {
              setPage(0);
              setFilters(next);
            }}
          />
        )}
        {error && <ErrorState title={error} onRetry={() => void load()} />}
        {!ledgerId && !error && (
          <EmptyState title={t("accounting.reports.pickLedger")} />
        )}
        {book && ledgerId && range.from && range.to && (
          <DailyClosing ledgerId={ledgerId} from={range.from} to={range.to} branchId={range.branchId} currency={currency} />
        )}
        {report && (
          <>
            <LedgerTotals report={report} currency={currency} />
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
