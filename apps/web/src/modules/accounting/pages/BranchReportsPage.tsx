import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input, Select, useAsyncData } from "@boilerplate/ui-common";
import {
  branchReport,
  type BranchKind,
  type ColumnsBy,
} from "../api/branchReports";
import { BranchTable } from "../components/branches/BranchTable";
import { listCompanies } from "../api/companies";

const KINDS = ["profit-loss", "trial-balance", "balance-sheet"] as const;

/** Profit and loss, trial balance and balance sheet: a column for each branch and the consolidated total. */
export function BranchReportsPage() {
  const { t } = useTranslation();
  const [kind, setKind] = useState<BranchKind>("profit-loss");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [by, setBy] = useState<ColumnsBy>("branch");
  const companies = useAsyncData(listCompanies, t("accounting.loadFailed"));
  const load = useCallback(
    () => branchReport(kind, from, to, by),
    [kind, from, to, by],
  );
  const { data } = useAsyncData(load, t("accounting.byBranch.failed"));
  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap gap-3 [&_.ui-field]:mb-0">
        {!!companies.data?.length && (
          <Select
            label={t("accounting.byBranch.by")}
            value={by}
            options={(["branch", "company"] as const).map((v) => ({
              value: v,
              label: t(`accounting.byBranch.${v}`),
            }))}
            onChange={(e) => setBy(e.target.value as ColumnsBy)}
          />
        )}
        <Select
          label={t("accounting.byBranch.report")}
          value={kind}
          options={KINDS.map((k) => ({
            value: k,
            label: t(`accounting.tabs.${k}`),
          }))}
          onChange={(e) => setKind(e.target.value as BranchKind)}
        />
        {kind !== "balance-sheet" && (
          <Input
            type="date"
            label={t("accounting.byBranch.from")}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        )}
        <Input
          type="date"
          label={t("accounting.byBranch.to")}
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
      </div>
      {data && <BranchTable data={data} />}
    </div>
  );
}
