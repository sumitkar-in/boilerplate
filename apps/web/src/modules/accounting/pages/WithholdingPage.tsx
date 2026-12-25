import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  ErrorState,
  MoneyDisplay,
  useAccess,
  useAsyncData,
  useServerTable,
} from "@boilerplate/ui-common";
import {
  listWithholdingEntries,
  type WithholdingEntry,
} from "../api/withholding";
import { withholdingColumns } from "../components/tax/withholdingColumns";
import { WithholdingSetup } from "../components/tax/WithholdingSetup";

/** Income-tax deducted (TDS) and collected (TCS) on posted documents. */
export function WithholdingPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const table = useServerTable();
  const { page, pageSize, setPage } = table;
  const load = useCallback(
    () => listWithholdingEntries(pageSize, (page - 1) * pageSize),
    [page, pageSize],
  );
  const { data, error } = useAsyncData(load, t("accounting.loadFailed"));

  return (
    <section
      className="flex flex-col gap-3"
      aria-label={t("accounting.tabs.withholding")}
    >
      {canConfigure && <WithholdingSetup />}
      {error && <ErrorState title={error} />}
      <AdvancedDataTable<WithholdingEntry>
        data={data?.rows ?? []}
        columns={withholdingColumns(t, (minor, code) => (
          <MoneyDisplay minorUnits={minor} currency={code} />
        ))}
        rowKey={(r) => r.voucherId}
        isLoading={data === null && !error}
        emptyMessage={t("accounting.reports.empty")}
        enableToolbar={false}
        pagination={{
          page,
          pageSize,
          total: data?.total ?? 0,
          onPageChange: setPage,
          onPageSizeChange: table.setPageSize,
        }}
      />
    </section>
  );
}
