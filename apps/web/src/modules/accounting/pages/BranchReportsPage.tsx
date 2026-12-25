import { Fragment, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Input,
  MoneyDisplay,
  Select,
  useAsyncData,
} from "@boilerplate/ui-common";
import {
  branchReport,
  sectionsOf,
  type BranchKind,
} from "../api/branchReports";

const KINDS = ["profit-loss", "trial-balance", "balance-sheet"] as const;

/** Profit and loss, trial balance and balance sheet: a column for each branch and the consolidated total. */
export function BranchReportsPage() {
  const { t } = useTranslation();
  const [kind, setKind] = useState<BranchKind>("profit-loss");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState(() => new Date().toLocaleDateString("en-CA"));
  const load = useCallback(
    () => branchReport(kind, from, to),
    [kind, from, to],
  );
  const { data } = useAsyncData(load, t("accounting.byBranch.failed"));
  const money = (minor: string) =>
    data?.currency ? (
      <MoneyDisplay minorUnits={minor} currency={data.currency} />
    ) : (
      minor
    );
  const columns = data?.branches ?? [];

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap gap-3 [&_.ui-field]:mb-0">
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
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="text-start">{t("accounting.byBranch.ledger")}</th>
              {columns.map((b) => (
                <th key={b.key} className="text-end">
                  {b.key === "none" ? t("accounting.byBranch.none") : b.name}
                </th>
              ))}
              <th className="text-end">{t("accounting.byBranch.total")}</th>
            </tr>
          </thead>
          <tbody>
            {data &&
              sectionsOf(data).map((s) => (
                <Fragment key={s.title}>
                  {s.rows.map((r) => (
                    <tr key={r.ledgerId}>
                      <td>{`${r.code} ${r.name}`}</td>
                      {columns.map((b) => (
                        <td key={b.key} className="text-end">
                          {money(r.byBranch[b.key])}
                        </td>
                      ))}
                      <td className="text-end">{money(r.totalMinor)}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-[var(--border)] font-semibold">
                    <td>{t(`accounting.byBranch.sections.${s.title}`)}</td>
                    {columns.map((b) => (
                      <td key={b.key} className="text-end">
                        {money(s.totals.byBranch[b.key])}
                      </td>
                    ))}
                    <td className="text-end">{money(s.totals.totalMinor)}</td>
                  </tr>
                </Fragment>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
