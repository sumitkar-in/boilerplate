import { useTranslation } from "react-i18next";
import { EmptyState, MoneyDisplay } from "@boilerplate/ui-common";
import type { ReportTable } from "../../api/reports";

/** The rows as the server grouped and ordered them, with its totals. */
export function ReportRows({ table }: { table: ReportTable }) {
  const { t } = useTranslation();
  if (table.rows.length === 0)
    return <EmptyState title={t("retail.analytics.empty")} />;
  const cell = (type: string, value: string | undefined) => {
    if (value === undefined) return null;
    return type === "money" ? (
      <MoneyDisplay minorUnits={value} currency={table.currency} />
    ) : (
      value
    );
  };
  const align = (type: string) => (type === "text" ? "text-start" : "text-end");
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr>
            {table.columns.map((c) => (
              <th key={c.key} className={align(c.type)}>
                {t(`retail.analytics.cols.${c.key}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r, i) => (
            <tr key={i} className="border-t border-[var(--border)]">
              {table.columns.map((c) => (
                <td key={c.key} className={align(c.type)}>
                  {cell(c.type, r[c.key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-[var(--border)] font-semibold">
            {table.columns.map((c, i) => (
              <td key={c.key} className={align(c.type)}>
                {i === 0
                  ? t("retail.analytics.total")
                  : cell(c.type, table.totals[c.key])}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
