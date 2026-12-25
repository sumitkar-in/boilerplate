import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { myDays, myPunches } from "../api/attendance";
import { FieldCheckin } from "../components/FieldCheckin";
import { DaysTable } from "../components/DaysTable";
import { MonthPicker } from "../components/MonthPicker";
import { MyMonthExtras } from "../components/MyMonthExtras";
import { PunchBar } from "../components/PunchBar";
import { RequestPanel } from "../components/RequestPanel";
import { monthRange } from "../month";

/** Punch in or out, and see your own month. */
export function MyAttendancePage() {
  const { t } = useTranslation();
  const [offset, setOffset] = useState(0);
  const { from, to, label } = monthRange(offset);
  const load = useCallback(() => myDays(from, to), [from, to]);
  const failed = t("attendance.failed");
  const days = useAsyncData(load, failed);
  const punches = useAsyncData(myPunches, failed);

  if (punches.error) return <p>{t("attendance.noRecord")}</p>;
  const last = punches.data?.[0];
  return (
    <>
      <div className="mb-3 flex items-center gap-3">
        <PunchBar
          onPunched={() => void Promise.all([days.reload(), punches.reload()])}
        />
        {last && (
          <span>
            {t("attendance.lastPunch", {
              at: new Date(last.punchedAt).toLocaleString(),
            })}
          </span>
        )}
      </div>
      <FieldCheckin />
      <RequestPanel />
      <MonthPicker label={label} onStep={(by) => setOffset((n) => n + by)} />
      <DaysTable days={days.data ?? []} />
      <MyMonthExtras from={from} to={to} />
    </>
  );
}
