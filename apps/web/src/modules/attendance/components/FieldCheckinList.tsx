import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import type { ServerTableQuery } from "@boilerplate/ui-common";
import { ServerListPage } from "../../../core/components/ServerListPage";
import { checkinPage } from "../api/attendance";
import { checkinColumns } from "../auditColumns";

export function FieldCheckinList({ from, to }: { from: string; to: string }) {
  const { t } = useTranslation();
  const load = useCallback(
    (q: ServerTableQuery) => checkinPage(from, to, q),
    [from, to],
  );
  return (
    <>
      <h3>{t("attendance.field.title")}</h3>
      <ServerListPage
        key={from}
        title={t("attendance.field.title")}
        emptyMessage={t("attendance.field.none")}
        searchPlaceholder={t("attendance.searchPeople")}
        loadFailed={t("attendance.failed")}
        load={load}
        columns={checkinColumns(t)}
        rowKey={(r) => r.id}
      />
    </>
  );
}
