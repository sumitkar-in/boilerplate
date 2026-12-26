import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { AdvancedDataTable, useAsyncData } from "@boilerplate/ui-common";
import { bonusRegister, type BonusPaid } from "../api/claims";
import { col } from "./col";
import { money } from "./money";

/** The year's bonus payment register, and the date it has to be paid by. */
export function BonusRegister({ year }: { year: number }) {
  const { t, i18n } = useTranslation();
  const load = useCallback(() => bonusRegister(year), [year]);
  const { data, loading } = useAsyncData(load, t("payroll.loadFailed"));
  const columns = [
    col<BonusPaid>(
      "who",
      t("payroll.adjustments.employee"),
      (r) => r.employeeName,
    ),
    col<BonusPaid>("amount", t("payroll.claims.amount"), (r) =>
      money(r.amountMinor, r.currency, i18n.language),
    ),
    col<BonusPaid>("month", t("payroll.bonus.inMonth"), (r) => r.month),
    col<BonusPaid>(
      "approved",
      t("payroll.bonus.approvedOn"),
      (r) => r.approvedOn ?? t("payroll.bonus.notApproved"),
    ),
  ];
  return (
    <div>
      <h3>{t("payroll.bonus.register")}</h3>
      {data && (
        <p>
          {data.dueOn
            ? t("payroll.bonus.dueOn", { date: data.dueOn })
            : t("payroll.dues.notInstalled")}
        </p>
      )}
      <AdvancedDataTable<BonusPaid>
        data={data?.rows ?? []}
        columns={columns}
        rowKey={(r) => r.id}
        isLoading={loading}
        emptyMessage={t("payroll.bonus.noPayments")}
      />
    </div>
  );
}
