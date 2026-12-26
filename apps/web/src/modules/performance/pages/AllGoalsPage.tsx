import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useAsyncData,
  useServerTable,
} from "@boilerplate/ui-common";
import { pageGoals, type Goal } from "../api/performance";
import { GoalForm } from "../components/GoalForm";
import { goalColumns } from "../components/goalColumns";

/** Every goal HR may see, searched and paged on the server. */
export function AllGoalsPage() {
  const { t } = useTranslation();
  const table = useServerTable();
  const load = useCallback(() => pageGoals(table.query), [table.query]);
  const { data, loading, reload } = useAsyncData(load, t("performance.failed"));
  const [adding, setAdding] = useState(false);
  return (
    <>
      <AdvancedDataTable<Goal>
        data={data?.rows ?? []}
        columns={goalColumns(t, "all", () => void reload())}
        rowKey={(g) => g.id}
        isLoading={loading}
        emptyMessage={t("performance.goals.empty")}
        searchValue={table.search}
        onSearchChange={table.setSearch}
        pagination={{
          page: table.page,
          pageSize: table.pageSize,
          total: data?.total ?? 0,
          onPageChange: table.setPage,
          onPageSizeChange: table.setPageSize,
        }}
        toolbarActions={
          <Button variant="primary" size="sm" onClick={() => setAdding(true)}>
            <Plus size={14} aria-hidden="true" />
            {t("performance.goals.add")}
          </Button>
        }
      />
      {adding && (
        <GoalForm
          view="all"
          parents={data?.rows ?? []}
          onClose={() => setAdding(false)}
          onDone={() => void reload()}
        />
      )}
    </>
  );
}
