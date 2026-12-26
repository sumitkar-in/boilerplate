import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  useAccess,
  useAsyncData,
} from "@boilerplate/ui-common";
import { bonusPreview, type BonusRow } from "../api/claims";
import { BonusPay } from "../components/BonusPay";
import { BonusRegister } from "../components/BonusRegister";
import { col } from "../components/col";
import { money } from "../components/money";

/** A year's bonus, to be looked over before it is put into a month's pay. */
export function BonusPage() {
  const { t, i18n } = useTranslation();
  const { canConfigure } = useAccess();
  const [year, setYear] = useState(new Date().getFullYear() - 1);
  const load = useCallback(() => bonusPreview(year), [year]);
  const { data, loading, reload } = useAsyncData(load, t("payroll.loadFailed"));
  const amount = (r: BonusRow, value: string) =>
    money(value, r.currency, i18n.language);
  const columns = [
    col<BonusRow>(
      "who",
      t("payroll.adjustments.employee"),
      (r) => r.employeeName,
    ),
    col<BonusRow>("months", t("payroll.bonus.months"), (r) => String(r.months)),
    col<BonusRow>("earned", t("payroll.bonus.earned"), (r) =>
      amount(r, r.earnedMinor),
    ),
    col<BonusRow>("paid", t("payroll.bonus.paid"), (r) =>
      amount(r, r.paidMinor),
    ),
    col<BonusRow>("payable", t("payroll.bonus.payable"), (r) =>
      amount(r, r.payableMinor),
    ),
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("payroll.bonus.title")}
    >
      <div className="ui-page-body">
        <label>
          {t("payroll.bonus.year")}{" "}
          <input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          />
        </label>
        {canConfigure && <BonusPay year={year} onDone={() => void reload()} />}
        <AdvancedDataTable<BonusRow>
          data={data ?? []}
          columns={columns}
          rowKey={(r) => r.employeeId}
          isLoading={loading}
          emptyMessage={t("payroll.bonus.empty")}
        />
        <BonusRegister year={year} />
      </div>
    </section>
  );
}
