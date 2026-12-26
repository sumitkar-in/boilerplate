import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Calculator, History, PlusCircle } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  ErrorState,
  MoneyDisplay,
  useAccess,
  useAsyncData,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { getPeriods } from "../api";
import { listBoxes, type PettyCashBox } from "../api/pettyCash";
import { BoxDialog, type BoxAction } from "../components/petty/BoxDialog";
import { BoxHistory } from "../components/petty/BoxHistory";
import { usePagedList } from "../components/receivables/usePagedList";

const NO_FILTERS = {};

/** Petty cash boxes. Spending from one is an expense paid from its account. */
export function PettyCashPage() {
  const { t } = useTranslation();
  const { canWrite, canConfigure } = useAccess();
  const [history, setHistory] = useState<PettyCashBox>();
  const [open, setOpen] = useState<{ action: BoxAction; box?: PettyCashBox }>();
  const periods = useAsyncData(getPeriods, t("accounting.loadFailed"));
  const currency = periods.data?.baseCurrency ?? "";
  const { table, data, loading, error, reload } = usePagedList(
    listBoxes,
    NO_FILTERS,
    t("accounting.loadFailed"),
  );
  const plain = { sortable: false, filterable: false } as const;
  const money = (
    key: "floatMinor" | "balanceMinor",
    title: string,
  ): AdvancedTableColumn<PettyCashBox> => ({
    key,
    title,
    ...plain,
    align: "right",
    getValue: (r) => r[key],
    render: (r) =>
      currency ? (
        <MoneyDisplay minorUnits={r[key]} currency={currency} />
      ) : null,
  });
  const columns: AdvancedTableColumn<PettyCashBox>[] = [
    {
      key: "name",
      title: t("accounting.recurring.name"),
      ...plain,
      getValue: (r) => r.name,
      render: (r) => (
        <Link to={`../ledger?ledgerId=${r.ledgerId}`}>{r.name}</Link>
      ),
    },
    money("floatMinor", t("accounting.petty.float")),
    money("balanceMinor", t("accounting.petty.balance")),
    {
      key: "actions",
      title: "",
      ...plain,
      getValue: () => "",
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            aria-label={t("accounting.petty.history")}
            onClick={() => setHistory(r)}
          >
            <History size={14} aria-hidden="true" />
          </Button>
          {canWrite && r.isActive && (
            <>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t("accounting.petty.replenish")}
                onClick={() => setOpen({ action: "replenish", box: r })}
              >
                <PlusCircle size={14} aria-hidden="true" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t("accounting.petty.count")}
                onClick={() => setOpen({ action: "count", box: r })}
              >
                <Calculator size={14} aria-hidden="true" />
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.petty.title")}
    >
      <div className="ui-page-body">
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        {canWrite && (
          <div className="flex justify-end gap-2 px-4 py-2">
            <Link to="../expenses">{t("accounting.petty.spend")}</Link>
            <Button
              variant="primary"
              onClick={() => setOpen({ action: "create" })}
            >
              {t("accounting.petty.create")}
            </Button>
          </div>
        )}
        <AdvancedDataTable<PettyCashBox>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("accounting.petty.empty")}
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
      {history && (
        <BoxHistory
          key={history.id}
          box={history}
          canEdit={canConfigure}
          onClose={() => setHistory(undefined)}
          onDone={() => void reload()}
        />
      )}
      {open && (
        <BoxDialog
          {...open}
          onClose={() => setOpen(undefined)}
          onDone={() => void reload()}
        />
      )}
    </section>
  );
}
