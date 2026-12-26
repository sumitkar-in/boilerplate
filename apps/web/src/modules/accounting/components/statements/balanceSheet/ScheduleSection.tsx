import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FlatStatementView } from "../FlatStatementView";

type Props = { filters: { asOf?: string; branchId?: string }; children: React.ReactNode };

/** Switches the balance sheet between its group tree (the children) and the view by schedule line. */
export function ScheduleSection({ filters, children }: Props) {
  const { t } = useTranslation();
  const [bySchedule, setBySchedule] = useState(false);
  const [previousYear, setPreviousYear] = useState(false);
  // A comparison needs an as-of date to go a year back from.
  const compared = previousYear && Boolean(filters.asOf);
  const query = Object.fromEntries(
    Object.entries({
      asOf: filters.asOf,
      branchId: filters.branchId,
      compare: compared ? "previous-year" : "",
    }).filter(([, v]) => v),
  ) as Record<string, string>;

  return (
    <>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={bySchedule} onChange={(e) => setBySchedule(e.target.checked)} />
          {t("accounting.columns.bySchedule")}
        </label>
        {bySchedule && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={compared}
              disabled={!filters.asOf}
              onChange={(e) => setPreviousYear(e.target.checked)}
            />
            {t("accounting.columns.comparePreviousYear")}
          </label>
        )}
      </div>
      {bySchedule ? (
        <FlatStatementView path="balance-sheet/schedule" resource="balance-sheet-schedule" query={query} />
      ) : (
        children
      )}
    </>
  );
}
