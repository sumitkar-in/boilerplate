import { useTranslation } from "react-i18next";
import { MoneyDisplay, Select } from "@boilerplate/ui-common";
import type { DayBookGroup } from "../../api";

const DAY_BOOK_COLUMNS = ["type", "branch", "narration"] as const;
const GROUPS = ["type", "date", "month"] as const;

type Props = {
  groupBy: string;
  onGroupBy: (value: string) => void;
  hidden: string[];
  onHidden: (keys: string[]) => void;
  groups?: DayBookGroup[];
  currency?: string;
};

/** Which columns to show, and totals of the whole range by type, day or month. */
export function DayBookView({
  groupBy,
  onGroupBy,
  hidden,
  onHidden,
  groups,
  currency,
}: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2 px-4 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <Select
          label={t("accounting.reports.groupBy")}
          value={groupBy}
          options={[
            { value: "", label: t("accounting.reports.noGroup") },
            ...GROUPS.map((g) => ({
              value: g,
              label: t(`accounting.reports.groups.${g}`),
            })),
          ]}
          onChange={(e) => onGroupBy(e.target.value)}
        />
        {DAY_BOOK_COLUMNS.map((key) => (
          <label key={key} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={!hidden.includes(key)}
              onChange={() =>
                onHidden(
                  hidden.includes(key)
                    ? hidden.filter((h) => h !== key)
                    : [...hidden, key],
                )
              }
            />
            {t(`accounting.reports.${key}`)}
          </label>
        ))}
      </div>
      {currency && !!groups?.length && (
        <ul className="flex flex-col gap-1">
          {groups.map((g) => (
            <li key={g.key} className="flex justify-between gap-3">
              <span>
                {g.key} ({g.count})
              </span>
              <MoneyDisplay minorUnits={g.totalMinor} currency={currency} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
