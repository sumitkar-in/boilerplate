import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button, useAsyncData } from "@boilerplate/ui-common";
import { teamCalendar } from "../api/leave";
import { monthRange } from "../month";

/** Who is away in a month, and the holidays in it. */
export function CalendarPage() {
  const { t } = useTranslation();
  const [offset, setOffset] = useState(0);
  const { from, to, label } = monthRange(offset);
  const load = useCallback(() => teamCalendar(from, to), [from, to]);
  const { data } = useAsyncData(load, t("leave.loadFailed"));
  const step = (by: number, name: string, Icon: typeof ChevronLeft) => (
    <Button
      size="sm"
      variant="ghost"
      aria-label={t(`leave.${name}`)}
      onClick={() => setOffset((n) => n + by)}
    >
      <Icon size={16} aria-hidden="true" />
    </Button>
  );

  return (
    <>
      <div className="mb-3 flex items-center gap-2">
        {step(-1, "previousMonth", ChevronLeft)}
        <h3>{label}</h3>
        {step(1, "nextMonth", ChevronRight)}
      </div>
      <ul>
        {data?.leave.map((l) => (
          <li key={l.id}>
            {l.fromDate} – {l.toDate} · {l.employeeName} ·{" "}
            {t(`leave.statuses.${l.status}`)}
          </li>
        ))}
      </ul>
      {data && !data.leave.length && <p>{t("leave.nobodyAway")}</p>}
      {!!data?.holidays.length && (
        <>
          <h3>{t("leave.setup.holidays")}</h3>
          <ul>
            {data.holidays.map((h) => (
              <li key={h.id}>
                {h.holidayDate} · {h.name}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
