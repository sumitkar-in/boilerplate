import { LEAVE_UNITS_PER_DAY } from "@boilerplate/contracts";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  useAsyncData,
  useServerTable,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { balanceReport, type BalanceRow } from "../api/leave";
import { ExportBalancesButton } from "../components/ExportBalancesButton";

const AMOUNTS = [
  "granted",
  "carried",
  "taken",
  "encashed",
  "lapsed",
  "balance",
] as const;

const SPENT = new Set<string>(["taken", "encashed", "lapsed"]);

/** Balances of one leave year, split by what moved them. */
export function ReportsPage() {
  const { t } = useTranslation();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const table = useServerTable();
  const load = useCallback(
    () => balanceReport(year, table.query),
    [year, table.query],
  );
  const { data, loading } = useAsyncData(load, t("leave.loadFailed"));
  const column = (
    key: string,
    getValue: (r: BalanceRow) => string,
  ): AdvancedTableColumn<BalanceRow> => ({
    key,
    title: t(`leave.report.${key}`),
    getValue,
    filterable: false,
    sortable: false,
  });

  return (
    <AdvancedDataTable<BalanceRow>
      data={data?.rows ?? []}
      columns={[
        column("employee", (r) => r.employeeName),
        column("type", (r) => r.leaveType),
        ...AMOUNTS.map((k) =>
          column(k, (r) =>
            // What left the balance reads as an amount; the heading says which way it went.
            String((SPENT.has(k) ? -r[k] : r[k]) / LEAVE_UNITS_PER_DAY),
          ),
        ),
      ]}
      rowKey={(r) => `${r.employeeId}:${r.leaveType}`}
      isLoading={loading}
      emptyMessage={t("leave.report.empty")}
      toolbarActions={
        <>
          <ExportBalancesButton year={year} />
          <input
            className="ui-input"
            type="number"
            aria-label={t("leave.setup.year")}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          />
        </>
      }
      pagination={{
        page: table.page,
        pageSize: table.pageSize,
        total: data?.total ?? 0,
        onPageChange: table.setPage,
        onPageSizeChange: table.setPageSize,
      }}
    />
  );
}
