import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  useAccess,
  useAsyncData,
} from "@boilerplate/ui-common";
import { commissionPreview, type CommissionRow } from "../api/claims";
import { col } from "../components/col";
import { CommissionActions } from "../components/CommissionActions";
import { money } from "../components/money";

export function CommissionPage() {
  const { t, i18n } = useTranslation();
  const { canConfigure } = useAccess();
  const [upTo, setUpTo] = useState(() => new Date().toISOString().slice(0, 10));
  const load = useCallback(() => commissionPreview(upTo), [upTo]);
  const { data, loading, reload } = useAsyncData(load, t("payroll.loadFailed"));
  const amount = (r: CommissionRow, value: string) =>
    money(value, r.currency, i18n.language);
  const columns = [
    col<CommissionRow>(
      "who",
      t("payroll.adjustments.employee"),
      (r) => r.employeeName,
    ),
    col<CommissionRow>("docs", t("payroll.commission.documents"), (r) =>
      String(r.documents),
    ),
    col<CommissionRow>("base", t("payroll.commission.sales"), (r) =>
      amount(r, r.baseMinor),
    ),
    col<CommissionRow>("amount", t("payroll.commission.amount"), (r) =>
      amount(r, r.amountMinor),
    ),
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("payroll.commission.title")}
    >
      <div className="ui-page-body">
        <label>
          {t("payroll.commission.upTo")}{" "}
          <input
            type="date"
            value={upTo}
            onChange={(e) => setUpTo(e.target.value)}
          />
        </label>
        {canConfigure && (
          <CommissionActions upTo={upTo} onDone={() => void reload()} />
        )}
        <AdvancedDataTable<CommissionRow>
          data={data ?? []}
          columns={columns}
          rowKey={(r) => `${r.employeeId}:${r.currency}`}
          isLoading={loading}
          emptyMessage={t("payroll.commission.empty")}
        />
      </div>
    </section>
  );
}
