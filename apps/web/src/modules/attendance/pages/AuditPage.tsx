import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ServerTableQuery } from "@boilerplate/ui-common";
import { ServerListPage } from "../../../core/components/ServerListPage";
import { auditTrail, type PeriodEvent } from "../api/attendance";
import { punchColumns } from "../auditColumns";
import { FieldCheckinList } from "../components/FieldCheckinList";
import { MonthPicker } from "../components/MonthPicker";
import { PeriodPanel } from "../components/PeriodPanel";
import { monthRange } from "../month";

/** Who punched or entered what, and which months were locked and reopened. */
export function AuditPage() {
  const { t } = useTranslation();
  const [offset, setOffset] = useState(0);
  const [events, setEvents] = useState<PeriodEvent[]>([]);
  const [version, setVersion] = useState(0);
  const { from, to, label } = monthRange(offset);
  const load = useCallback(
    (q: ServerTableQuery) =>
      auditTrail(from, to, q).then((page) => {
        setEvents(page.periods);
        return page;
      }),
    [from, to],
  );
  return (
    <>
      <PeriodPanel
        events={events}
        onReopened={() => setVersion((n) => n + 1)}
      />
      <MonthPicker label={label} onStep={(by) => setOffset((n) => n + by)} />
      <ServerListPage
        key={`${from}:${version}`}
        title={t("attendance.tabs.audit")}
        emptyMessage={t("attendance.audit.noPunches")}
        searchPlaceholder={t("attendance.searchPeople")}
        loadFailed={t("attendance.failed")}
        load={load}
        columns={punchColumns(t)}
        rowKey={(r) => r.id}
      />
      <FieldCheckinList from={from} to={to} />
    </>
  );
}
