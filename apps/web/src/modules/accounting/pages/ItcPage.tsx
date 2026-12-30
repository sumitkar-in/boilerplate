import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  Checkbox,
  ErrorState,
  MoneyDisplay,
  useAccess,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { listItc, type ItcKind, type ItcLine } from "../api/itc";
import { ItcDialog } from "../components/reconciliation/ItcDialog";
import { usePagedList } from "../components/receivables/usePagedList";

const ALL = {};
const UNPAID = { unpaid: "true" };
const AMOUNTS = [
  "amountMinor",
  "reversedMinor",
  "reclaimedMinor",
  "pendingMinor",
  "giveBackMinor",
] as const;

export function ItcPage() {
  const { t } = useTranslation();
  const { canWrite } = useAccess();
  const [chosen, setChosen] = useState<{ line: ItcLine; kind: ItcKind }>();
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const { table, data, loading, error, reload } = usePagedList(
    listItc,
    unpaidOnly ? UNPAID : ALL,
    t("accounting.loadFailed"),
  );
  const plain = { sortable: false, filterable: false } as const;
  const columns: AdvancedTableColumn<ItcLine>[] = [
    {
      key: "voucher",
      title: t("accounting.itc.voucher"),
      ...plain,
      getValue: (r) => `${r.number} · ${r.date} · ${r.component}`,
    },
    ...AMOUNTS.map((key) => ({
      key,
      title: t(`accounting.itc.cols.${key}`),
      ...plain,
      getValue: (r: ItcLine) => r[key],
      render: (r: ItcLine) => (
        <MoneyDisplay minorUnits={r[key]} currency={r.currency} />
      ),
    })),
    {
      key: "actions",
      title: "",
      ...plain,
      getValue: () => "",
      render: (r) =>
        canWrite && (
          <div className="flex gap-2">
            {r.reversibleMinor !== "0" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setChosen({ line: r, kind: "reverse" })}
              >
                {t("accounting.itc.reverse")}
              </Button>
            )}
            {r.reclaimableMinor !== "0" && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setChosen({ line: r, kind: "reclaim" })}
              >
                {t("accounting.itc.reclaim")}
              </Button>
            )}
          </div>
        ),
    },
  ];

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.itc.title")}
    >
      <div className="ui-page-body">
        <Checkbox
          label={t("accounting.itc.unpaidOnly")}
          checked={unpaidOnly}
          onChange={(e) => {
            setUnpaidOnly(e.target.checked);
            table.setPage(0);
          }}
        />
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        <AdvancedDataTable<ItcLine>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("accounting.itc.empty")}
          enableToolbar={false}
          pagination={{
            page: table.page,
            pageSize: table.pageSize,
            total: data?.total ?? 0,
            onPageChange: table.setPage,
            onPageSizeChange: table.setPageSize,
          }}
        />
      </div>
      {chosen && (
        <ItcDialog
          {...chosen}
          onClose={() => setChosen(undefined)}
          onDone={() => void reload()}
        />
      )}
    </section>
  );
}
