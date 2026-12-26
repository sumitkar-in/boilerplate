import { dayBookColumns } from "../components/reports/dayBookColumns";
import { DayBookView } from "../components/reports/DayBookView";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import {
  AdvancedDataTable,
  ErrorState,
  MoneyDisplay,
  useServerTable,
} from "@boilerplate/ui-common";
import { getDayBook, type DayBook, type DayBookRow, type Range } from "../api";
import { useBranches } from "../components/branches/useBranches";
import { ExportButtons } from "../components/ExportButtons";
import { RangeBar } from "../components/RangeBar";
import { TallyButton } from "../components/TallyButton";
import { useUrlRange } from "../components/useUrlRange";

/** Every voucher in date order for a range. The server pages and orders it; the table only shows the page. */
export function DayBookPage() {
  const { t } = useTranslation();
  const table = useServerTable();
  const { byId: branchById } = useBranches(false);
  const fromUrl = useUrlRange();
  const [range, setRange] = useState<Range>(fromUrl);
  const [params] = useSearchParams();
  // A journal, payment or receipt register is the day book narrowed to that kind.
  const kind = params.get("kind") ?? undefined;
  const [groupBy, setGroupBy] = useState("");
  const [hidden, setHidden] = useState<string[]>([]);
  const [book, setBook] = useState<DayBook | null>(null);
  const [error, setError] = useState("");
  const { page, pageSize, setPage } = table;

  const load = useCallback(async () => {
    try {
      setError("");
      setBook(
        await getDayBook({
          ...range,
          kind,
          groupBy: groupBy || undefined,
          limit: pageSize,
          offset: page * pageSize,
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : t("accounting.loadFailed"));
    }
  }, [range, kind, groupBy, page, pageSize, t]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const columns = dayBookColumns(t, branchById);
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t(
        kind
          ? `accounting.reportList.names.${kind}Register`
          : "accounting.reports.dayBook",
      )}
    >
      <div className="ui-page-body">
        {kind && (
          <h2 className="px-4 pt-2 font-semibold">
            {t(`accounting.reportList.names.${kind}Register`)}
          </h2>
        )}
        <RangeBar
          onApply={(r) => {
            setPage(0);
            setRange(r);
          }}
        />
        <div className="flex flex-wrap justify-end gap-2 px-4 py-2">
          <ExportButtons
            resource="day-book"
            query={{ ...range, ...(kind && { kind }) }}
          />
          {!kind && <TallyButton from={range.from} to={range.to} />}
        </div>
        <DayBookView
          groupBy={groupBy}
          onGroupBy={setGroupBy}
          hidden={hidden}
          onHidden={setHidden}
          groups={book?.groups}
          currency={book?.currency ?? undefined}
        />
        {error && <ErrorState title={error} onRetry={() => void load()} />}
        {book && (
          <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-soft)] px-4 py-2.5 text-sm">
            <span className="text-[var(--text-muted)]">
              {t("accounting.reports.rangeTotal", { count: book.total })}
            </span>
            <MoneyDisplay
              minorUnits={book.rangeTotalMinor}
              currency={book.currency ?? undefined}
            />
          </div>
        )}
        <AdvancedDataTable<DayBookRow>
          data={book?.rows ?? []}
          columns={columns.filter((c) => !hidden.includes(c.key))}
          rowKey={(r) => r.id}
          isLoading={book === null && !error}
          emptyMessage={t("accounting.reports.empty")}
          enableToolbar={false}
          pagination={{
            page,
            pageSize,
            total: book?.total ?? 0,
            onPageChange: setPage,
            onPageSizeChange: table.setPageSize,
          }}
        />
      </div>
    </section>
  );
}
