import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  useAsyncData,
  useServerTable,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { getDemand, type DemandRow } from "../../api/insights";

const today = () => new Date().toLocaleDateString("en-CA");

/** What sells, how long the stock lasts and what to order. */
export function DemandTable() {
  const { t } = useTranslation();
  const table = useServerTable();
  const { page, pageSize } = table;
  const load = useCallback(
    () =>
      getDemand({ date: today(), limit: pageSize, offset: page * pageSize }),
    [page, pageSize],
  );
  const { data } = useAsyncData(load, t("retail.failed"));
  const column = (
    key: keyof DemandRow,
    getValue: (r: DemandRow) => string | number,
  ): AdvancedTableColumn<DemandRow> => ({
    key,
    title: t(`retail.insights.cols.${key}`),
    sortable: false,
    filterable: false,
    getValue: (r) => String(getValue(r)),
  });

  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">{t("retail.insights.demandTitle")}</h2>
      {data && (
        <p className="text-sm opacity-70">
          {t("retail.insights.demandNote", {
            weeks: data.historyWeeks,
            lead: data.leadDays,
            cover: data.coverDays,
          })}
        </p>
      )}
      <AdvancedDataTable<DemandRow>
        data={data?.rows ?? []}
        rowKey={(r) => r.itemId}
        isLoading={!data}
        emptyMessage={t("retail.insights.nothing")}
        enableToolbar={false}
        columns={[
          column("item", (r) => r.item),
          column("onHand", (r) => r.onHand),
          column("perWeek", (r) => r.perWeek),
          column("daysLeft", (r) => r.daysLeft ?? "-"),
          column("suggestedOrder", (r) => r.suggestedOrder || "-"),
          column("flag", (r) => t(`retail.insights.flags.${r.flag}`)),
        ]}
        pagination={{
          page,
          pageSize,
          total: data?.total ?? 0,
          onPageChange: table.setPage,
          onPageSizeChange: table.setPageSize,
        }}
      />
    </section>
  );
}
