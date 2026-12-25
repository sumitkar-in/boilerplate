import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { MoneyDisplay } from "@boilerplate/ui-common";
import { sectionsOf, type BranchReport } from "../../api/branchReports";

/** A column for each branch or company, and the consolidated total. */
export function BranchTable({ data }: { data: BranchReport }) {
  const { t } = useTranslation();
  const columns = data.branches;
  const money = (minor: string) =>
    data.currency ? (
      <MoneyDisplay minorUnits={minor} currency={data.currency} />
    ) : (
      minor
    );
  const heading = (key: string, name: string) => {
    if (key === "none") return t("accounting.byBranch.none");
    return key === "main" ? t("accounting.companies.main") : name;
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className="text-start">{t("accounting.byBranch.ledger")}</th>
            {columns.map((b) => (
              <th key={b.key} className="text-end">
                {heading(b.key, b.name)}
              </th>
            ))}
            <th className="text-end">{t("accounting.byBranch.total")}</th>
          </tr>
        </thead>
        <tbody>
          {sectionsOf(data).map((s) => (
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
  );
}
