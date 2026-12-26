import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  useAccess,
  useAsyncData,
} from "@boilerplate/ui-common";
import { weeklyPay, type WeeklyPayRow } from "../api/claims";
import { col, drawn } from "../components/col";
import { localDate, money } from "../components/money";
import { WeekActions } from "../components/WeekActions";
import { WeeklyFiles } from "../components/WeeklyFiles";
import { WeeklyRowActions } from "../components/WeeklyRowActions";

const DAY_MS = 86_400_000;
/** The last Monday whose week has ended. */
function lastMonday() {
  const day = new Date(Date.now() - 7 * DAY_MS);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return localDate(day);
}

export function WeeklyPayPage() {
  const { t, i18n } = useTranslation();
  const { canConfigure } = useAccess();
  const [weekStart, setWeekStart] = useState(lastMonday);
  const [ticked, setTicked] = useState<string[]>([]);
  const load = useCallback(() => weeklyPay(weekStart), [weekStart]);
  const { data, loading, reload } = useAsyncData(load, t("payroll.loadFailed"));
  const done = () => {
    setTicked([]);
    void reload();
  };
  const employeeIds = [
    ...new Set(
      (data ?? [])
        .filter((r) => ticked.includes(r.id) && r.status === "prepared")
        .map((r) => r.employeeId),
    ),
  ];
  const amount = (r: WeeklyPayRow, value: string) =>
    money(value, r.currency, i18n.language);
  const columns = [
    col<WeeklyPayRow>(
      "who",
      t("payroll.adjustments.employee"),
      (r) => r.employeeName,
    ),
    col<WeeklyPayRow>(
      "period",
      t("payroll.weekly.period"),
      (r) => `${r.fromDate} - ${r.toDate}`,
    ),
    col<WeeklyPayRow>("days", t("payroll.weekly.days"), (r) => r.days),
    col<WeeklyPayRow>("earned", t("payroll.weekly.earned"), (r) =>
      amount(r, r.earnedMinor),
    ),
    col<WeeklyPayRow>("amount", t("payroll.weekly.amount"), (r) =>
      amount(r, r.amountMinor),
    ),
    col<WeeklyPayRow>("status", t("payroll.weekly.status"), (r) =>
      t(`payroll.weekly.statuses.${r.status}`),
    ),
    drawn<WeeklyPayRow>("actions", t("payroll.weekly.actions"), (r) => (
      <WeeklyRowActions row={r} onDone={done} />
    )),
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("payroll.weekly.title")}
    >
      <div className="ui-page-body">
        <label>
          {t("payroll.weekly.weekStart")}{" "}
          <input
            type="date"
            value={weekStart}
            onChange={(e) => {
              setWeekStart(e.target.value);
              setTicked([]);
            }}
          />
        </label>
        {canConfigure && (
          <WeekActions
            weekStart={weekStart}
            employeeIds={employeeIds}
            onDone={done}
          />
        )}
        {canConfigure && (
          <WeeklyFiles weekStart={weekStart} rows={data ?? []} onDone={done} />
        )}
        <AdvancedDataTable<WeeklyPayRow>
          data={data ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("payroll.weekly.empty")}
          selection={
            canConfigure
              ? {
                  selected: ticked,
                  onChange: setTicked,
                  isSelectable: (r) => r.status === "prepared",
                  selectAllLabel: t("payroll.weekly.selectAll"),
                  selectRowLabel: t("payroll.weekly.selectRow"),
                }
              : undefined
          }
        />
      </div>
    </section>
  );
}
