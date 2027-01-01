import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  useAccess,
  useToast,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { addPunch, dayPage, recalculate } from "../api/attendance";
import { ServerListPage } from "../../../core/components/ServerListPage";
import { dayColumns } from "../columns";
import { MonthPicker } from "../components/MonthPicker";
import { TeamForm, type TeamFormKind } from "../components/TeamForm";
import { PendingList } from "../components/PendingList";
import { monthRange } from "../month";

/** Everyone for administrators, the reporting line for managers. */
export function TeamAttendancePage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const [offset, setOffset] = useState(0);
  const [form, setForm] = useState<TeamFormKind | null>(null);
  const { from, to, label } = monthRange(offset);
  const scope = canConfigure ? "all" : "team";
  // A new key makes the list fetch again after a write made outside it.
  const [version, setVersion] = useState(0);
  const load = useCallback(
    (q: ServerTableQuery) => dayPage(scope, from, to, q),
    [scope, from, to],
  );
  const failed = t("attendance.failed");
  const reload = () => setVersion((n) => n + 1);

  async function refresh() {
    try {
      await recalculate(from, to);
      reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  return (
    <>
      {canConfigure && (
        <div className="mb-3 flex max-md:flex-wrap gap-2">
          <Button size="sm" onClick={() => void refresh()}>
            {t("attendance.recalculate")}
          </Button>
          <Button size="sm" onClick={() => setForm("punch")}>
            {t("attendance.addPunch")}
          </Button>
          <Button size="sm" onClick={() => setForm("lock")}>
            {t("attendance.lockMonth")}
          </Button>
          <Button size="sm" onClick={() => setForm("start")}>
            {t("attendance.startTracking")}
          </Button>
        </div>
      )}
      <PendingList />
      <MonthPicker label={label} onStep={(by) => setOffset((n) => n + by)} />
      <ServerListPage
        key={`${scope}:${from}:${version}`}
        title={t("attendance.tabs.team")}
        emptyMessage={t("attendance.noDays")}
        searchPlaceholder={t("attendance.searchPeople")}
        loadFailed={failed}
        load={load}
        columns={dayColumns(t)}
        rowKey={(d) => `${d.employeeId}:${d.workDate}`}
      />
      {form && (
        <TeamForm
          kind={form}
          onPunch={addPunch}
          onClose={() => setForm(null)}
          onDone={reload}
        />
      )}
    </>
  );
}
