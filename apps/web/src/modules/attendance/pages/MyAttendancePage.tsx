import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { LogIn } from "lucide-react";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { listDays, myPunches, punchNow } from "../api/attendance";
import { DaysTable } from "../components/DaysTable";
import { MonthPicker } from "../components/MonthPicker";
import { RequestPanel } from "../components/RequestPanel";
import { monthRange } from "../month";

/** Punch in or out, and see your own month. */
export function MyAttendancePage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [offset, setOffset] = useState(0);
  const { from, to, label } = monthRange(offset);
  const load = useCallback(() => listDays("me", from, to), [from, to]);
  const failed = t("attendance.failed");
  const days = useAsyncData(load, failed);
  const punches = useAsyncData(myPunches, failed);

  async function punch() {
    try {
      await punchNow();
      showToast(t("attendance.punched"), "success");
      await Promise.all([days.reload(), punches.reload()]);
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  if (punches.error) return <p>{t("attendance.noRecord")}</p>;
  const last = punches.data?.[0];
  return (
    <>
      <div className="mb-3 flex items-center gap-3">
        <Button variant="primary" onClick={() => void punch()}>
          <LogIn size={14} aria-hidden="true" />
          {t("attendance.punch")}
        </Button>
        {last && (
          <span>
            {t("attendance.lastPunch", {
              at: new Date(last.punchedAt).toLocaleString(),
            })}
          </span>
        )}
      </div>
      <RequestPanel />
      <MonthPicker label={label} onStep={(by) => setOffset((n) => n + by)} />
      <DaysTable days={days.data ?? []} />
    </>
  );
}
