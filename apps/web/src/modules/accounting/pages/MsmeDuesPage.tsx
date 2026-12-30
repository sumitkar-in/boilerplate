import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Checkbox,
  ErrorState,
  Input,
  MoneyDisplay,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { listMsmeDues, type MsmeDue } from "../api/msme";
import { usePagedList } from "../components/receivables/usePagedList";

const TEXT = ["partyName", "billNo", "billDate", "payBy"] as const;

/** Unpaid bills of micro and small suppliers, the most urgent first. */
export function MsmeDuesPage() {
  const { t } = useTranslation();
  const [asOf, setAsOf] = useState("");
  const [late, setLate] = useState(false);
  const filters = useMemo(
    () => ({ asOf: asOf || undefined, late: late ? "true" : undefined }),
    [asOf, late],
  );
  const { table, data, loading, error, reload } = usePagedList(
    listMsmeDues,
    filters,
    t("accounting.loadFailed"),
  );
  const plain = { sortable: false, filterable: false } as const;
  const columns: AdvancedTableColumn<MsmeDue>[] = [
    ...TEXT.map((key) => ({
      key,
      title: t(`accounting.msme.cols.${key}`),
      ...plain,
      getValue: (r: MsmeDue) => r[key],
    })),
    {
      key: "daysLate",
      title: t("accounting.msme.cols.daysLate"),
      ...plain,
      getValue: (r) => (r.daysLate ? String(r.daysLate) : ""),
    },
    {
      key: "outstandingMinor",
      title: t("accounting.msme.cols.outstanding"),
      ...plain,
      getValue: (r) => r.outstandingMinor,
      render: (r) => (
        <MoneyDisplay minorUnits={r.outstandingMinor} currency={r.currency} />
      ),
    },
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.tabs.msme")}
    >
      <div className="ui-page-body">
        <p className="text-sm">{t("accounting.msme.help")}</p>
        <div className="flex flex-wrap items-end gap-3 py-2">
          <Input
            type="date"
            label={t("accounting.ageing.asOf")}
            value={asOf}
            onChange={(e) => {
              setAsOf(e.target.value);
              table.setPage(0);
            }}
          />
          <Checkbox
            label={t("accounting.msme.lateOnly")}
            checked={late}
            onChange={(e) => {
              setLate(e.target.checked);
              table.setPage(0);
            }}
          />
        </div>
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        <AdvancedDataTable<MsmeDue>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("accounting.msme.empty")}
          enableToolbar={false}
          pagination={{
            page: table.page,
            pageSize: table.pageSize,
            total: data?.total ?? 0,
            onPageChange: table.setPage,
            onPageSizeChange: table.setPageSize,
          }}
        />
        {data?.rows[0] && (
          <p className="py-2 text-sm">
            {t("accounting.msme.lateTotal")}{" "}
            <MoneyDisplay
              minorUnits={data.lateMinor}
              currency={data.rows[0].currency}
            />
          </p>
        )}
      </div>
    </section>
  );
}
