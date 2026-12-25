import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Switch,
  useAccess,
  useAsyncData,
  useServerTable,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { listLogins, type LoginEvent } from "./loginHistoryApi";

/** Sign-ins to this workspace: your own, or everyone's for those who configure it. */
export function LoginHistoryPanel() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const table = useServerTable();
  const [everyone, setEveryone] = useState(false);
  const { page, pageSize } = table;
  const load = useCallback(
    () => listLogins(everyone, pageSize, page * pageSize),
    [everyone, page, pageSize],
  );
  const { data, loading } = useAsyncData(load, t("common.failed"));
  const columns = useMemo(() => {
    const text = (
      key: string,
      title: string,
      value: (r: LoginEvent) => string,
    ): AdvancedTableColumn<LoginEvent> => ({
      key,
      title,
      getValue: value,
      sortable: false,
      filterable: false,
    });
    return [
      text("when", t("signIns.when"), (r) =>
        new Date(r.createdAt).toLocaleString(),
      ),
      ...(everyone ? [text("who", t("signIns.who"), (r) => r.email)] : []),
      text("outcome", t("signIns.outcome"), (r) =>
        t(`signIns.outcomes.${r.outcome}`),
      ),
      text("ip", t("signIns.ip"), (r) => r.ip ?? ""),
      text("agent", t("signIns.device"), (r) => r.userAgent ?? ""),
    ];
  }, [everyone, t]);

  return (
    <div className="mt-6">
      <h2 className="mb-2 text-lg font-semibold">{t("signIns.title")}</h2>
      <AdvancedDataTable<LoginEvent>
        data={data?.rows ?? []}
        columns={columns}
        rowKey={(r) => r.id}
        isLoading={loading}
        emptyMessage={t("signIns.empty")}
        toolbarActions={
          canConfigure ? (
            <Switch
              label={t("signIns.everyone")}
              checked={everyone}
              onChange={(on) => {
                setEveryone(on);
                table.setPage(0);
              }}
            />
          ) : undefined
        }
        pagination={{
          page: table.page,
          pageSize: table.pageSize,
          total: data?.total ?? 0,
          onPageChange: table.setPage,
          onPageSizeChange: table.setPageSize,
        }}
      />
    </div>
  );
}
