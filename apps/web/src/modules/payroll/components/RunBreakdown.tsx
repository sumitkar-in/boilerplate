import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { listBranches, listDepartments, type Breakdown } from "../api/payroll";
import { money } from "./money";

const none = () => ({ rows: [] as { id: string; name: string }[], total: 0 });

/** Pay by department and by branch, as each person was placed when the run was worked out. */
export function RunBreakdown({
  byDepartment,
  byBranch,
  currency,
}: {
  byDepartment: Breakdown[];
  byBranch: Breakdown[];
  currency: string;
}) {
  const { t, i18n } = useTranslation();
  // Names are a convenience: without access to them the totals still show.
  const { data } = useAsyncData(
    useCallback(
      () =>
        Promise.all([
          listDepartments().catch(none),
          listBranches().catch(none),
        ]),
      [],
    ),
    t("payroll.loadFailed"),
  );
  if (!data) return null;
  const tables = [
    {
      title: t("payroll.runs.byDepartment"),
      rows: byDepartment,
      names: data[0],
    },
    { title: t("payroll.runs.byBranch"), rows: byBranch, names: data[1] },
  ];
  return (
    <>
      {tables.map(({ title, rows, names }) => (
        <div key={title} className="mb-4">
          <h3>{title}</h3>
          <ul>
            {rows.map((r) => (
              <li key={r.id ?? "none"}>
                {names.rows.find((n) => n.id === r.id)?.name ??
                  t("payroll.runs.unassigned")}
                : {r.people} · {t("payroll.runs.gross")}{" "}
                {money(r.grossMinor, currency, i18n.language)} ·{" "}
                {t("payroll.runs.net")}{" "}
                {money(r.netMinor, currency, i18n.language)} ·{" "}
                {t("payroll.runs.employer")}{" "}
                {money(r.employerMinor, currency, i18n.language)}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
