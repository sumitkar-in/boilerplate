import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Eye } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  ErrorState,
  StatusPill,
  useAccess,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { listBudgets, type Budget } from "../api/budgets";
import { BudgetDetail } from "../components/budgets/BudgetDetail";
import { BudgetForm } from "../components/budgets/BudgetForm";
import { usePagedList } from "../components/receivables/usePagedList";

const NO_FILTERS = {};

export function BudgetsPage() {
  const { t } = useTranslation();
  const { canWrite } = useAccess();
  const [open, setOpen] = useState<string>();
  const [adding, setAdding] = useState(false);
  const { table, data, loading, error, reload } = usePagedList(
    listBudgets,
    NO_FILTERS,
    t("accounting.loadFailed"),
  );
  const plain = { sortable: false, filterable: false } as const;
  const columns: AdvancedTableColumn<Budget>[] = [
    {
      key: "name",
      title: t("accounting.recurring.name"),
      ...plain,
      getValue: (r) => r.name,
    },
    {
      key: "year",
      title: t("accounting.budgets.yearStart"),
      ...plain,
      getValue: (r) => r.fiscalYearStart,
    },
    {
      key: "version",
      title: t("accounting.budgets.version"),
      ...plain,
      getValue: (r) => String(r.version),
    },
    {
      key: "status",
      title: t("accounting.drafts.status"),
      ...plain,
      getValue: (r) => r.status,
      render: (r) => (
        <StatusPill
          label={t(`accounting.budgets.statuses.${r.status}`)}
          tone={r.status === "approved" ? "success" : "neutral"}
        />
      ),
    },
    {
      key: "open",
      title: "",
      ...plain,
      getValue: () => "",
      render: (r) => (
        <Button
          size="sm"
          variant="ghost"
          aria-label={t("accounting.drafts.open")}
          onClick={() => setOpen(r.id)}
        >
          <Eye size={14} aria-hidden="true" />
        </Button>
      ),
    },
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.budgets.title")}
    >
      <div className="ui-page-body">
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        {canWrite && (
          <div className="flex justify-end px-4 py-2">
            <Button variant="primary" onClick={() => setAdding(true)}>
              {t("accounting.budgets.create")}
            </Button>
          </div>
        )}
        <AdvancedDataTable<Budget>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("accounting.budgets.empty")}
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
      {adding && (
        <BudgetForm
          onClose={() => setAdding(false)}
          onSaved={() => void reload()}
        />
      )}
      {open && (
        <BudgetDetail
          key={open}
          id={open}
          onClose={() => setOpen(undefined)}
          onChanged={() => void reload()}
        />
      )}
    </section>
  );
}
