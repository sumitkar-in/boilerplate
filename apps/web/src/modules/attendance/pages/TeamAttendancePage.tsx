import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { addPunch, listDays, recalculate } from "../api/attendance";
import { DaysTable } from "../components/DaysTable";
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
  const load = useCallback(() => listDays(scope, from, to), [scope, from, to]);
  const failed = t("attendance.failed");
  const days = useAsyncData(load, failed);

  async function refresh() {
    try {
      await recalculate(from, to);
      await days.reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  return (
    <>
      {canConfigure && (
        <div className="mb-3 flex gap-2">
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
      <DaysTable days={days.data ?? []} />
      {form && (
        <TeamForm
          kind={form}
          onPunch={addPunch}
          onClose={() => setForm(null)}
          onDone={() => void days.reload()}
        />
      )}
    </>
  );
}
