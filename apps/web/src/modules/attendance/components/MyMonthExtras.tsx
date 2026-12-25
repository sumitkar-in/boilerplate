import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { myRoster, punchHistory } from "../api/attendance";

const DAY_MINUTES = 24 * 60;
const clock = (minutes: number) => {
  const m = minutes % DAY_MINUTES;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(Math.floor(m / 60))}:${two(m % 60)}`;
};

/** Your shifts and every punch of the month shown. */
export function MyMonthExtras({ from, to }: { from: string; to: string }) {
  const { t } = useTranslation();
  const failed = t("attendance.failed");
  const roster = useAsyncData(
    useCallback(() => myRoster(from, to), [from, to]),
    failed,
  );
  const punches = useAsyncData(
    useCallback(() => punchHistory(from, to), [from, to]),
    failed,
  );
  return (
    <>
      <h3>{t("ess.shifts.title")}</h3>
      <ul>
        {roster.data?.map((day) => (
          <li key={day.date}>
            {day.date} ·{" "}
            {day.off
              ? t("ess.shifts.off")
              : day.shiftName
                ? `${day.shiftName} ${day.segments
                    .map((s) => `${clock(s.start)}–${clock(s.end)}`)
                    .join(", ")}`
                : t("ess.shifts.none")}
          </li>
        ))}
      </ul>
      <h3>{t("ess.punches.title")}</h3>
      {punches.data?.length === 0 && <p>{t("ess.punches.none")}</p>}
      <ul>
        {punches.data?.map((p) => (
          <li key={p.id}>{new Date(p.punchedAt).toLocaleString()}</li>
        ))}
      </ul>
    </>
  );
}
