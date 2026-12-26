import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { AdvancedDataTable, useAsyncData } from "@boilerplate/ui-common";
import { claimReport, type ClaimReportRow } from "../api/claims";
import { col } from "./col";
import { localDate, money } from "./money";

/** What was claimed over some months, by category and where each claim stands. */
export function ClaimReport() {
  const { t, i18n } = useTranslation();
  const thisMonth = localDate().slice(0, 7);
  const [from, setFrom] = useState(thisMonth);
  const [to, setTo] = useState(thisMonth);
  const load = useCallback(() => claimReport(from, to), [from, to]);
  const { data, loading } = useAsyncData(load, t("payroll.loadFailed"));
  const columns = [
    col<ClaimReportRow>(
      "category",
      t("payroll.claims.category"),
      (r) => r.category,
    ),
    col<ClaimReportRow>("status", t("payroll.status"), (r) =>
      t(`payroll.claims.statuses.${r.status}`),
    ),
    col<ClaimReportRow>("count", t("payroll.claims.count"), (r) =>
      String(r.claims),
    ),
    col<ClaimReportRow>("total", t("payroll.claims.amount"), (r) =>
      money(r.totalMinor, r.currency, i18n.language),
    ),
  ];
  const month = (label: string, value: string, set: (v: string) => void) => (
    <label>
      {label}{" "}
      <input
        type="month"
        value={value}
        onChange={(e) => e.target.value && set(e.target.value)}
      />
    </label>
  );
  return (
    <div>
      <h3>{t("payroll.claims.report")}</h3>
      {month(t("payroll.claims.from"), from, setFrom)}{" "}
      {month(t("payroll.claims.to"), to, setTo)}
      <AdvancedDataTable<ClaimReportRow>
        data={data ?? []}
        columns={columns}
        rowKey={(r) => `${r.category}:${r.status}:${r.currency}`}
        isLoading={loading}
        emptyMessage={t("payroll.claims.empty")}
      />
    </div>
  );
}
