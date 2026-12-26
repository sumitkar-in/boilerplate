import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  ErrorState,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { listAccountingAudit, type AuditRow } from "../api/integration";
import { usePagedList } from "../components/receivables/usePagedList";
import { TextInput } from "../components/tds/TextInput";

const COLUMNS = ["when", "who", "action", "details"] as const;
const VALUES: Record<(typeof COLUMNS)[number], (r: AuditRow) => string> = {
  when: (r) => r.createdAt.slice(0, 19).replace("T", " "),
  who: (r) => r.userEmail ?? "",
  action: (r) => r.action.replace("accounting.", ""),
  details: (r) => JSON.stringify(r.metadata ?? {}),
};

export function AuditPage() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const filters = useMemo(
    () => ({ search: search.trim() || undefined }),
    [search],
  );
  const { table, data, loading, error, reload } = usePagedList(
    listAccountingAudit,
    filters,
    t("accounting.loadFailed"),
  );
  const columns: AdvancedTableColumn<AuditRow>[] = COLUMNS.map((key) => ({
    key,
    title: t(`accounting.auditView.cols.${key}`),
    sortable: false,
    filterable: false,
    getValue: VALUES[key],
  }));

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.auditView.title")}
    >
      <div className="ui-page-body">
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        <div className="px-4 py-2 text-sm">
          <TextInput
            label={t("accounting.auditView.search")}
            value={search}
            onChange={(v) => {
              setSearch(v);
              table.setPage(0);
            }}
          />
        </div>
        <AdvancedDataTable<AuditRow>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("accounting.auditView.empty")}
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
    </section>
  );
}
